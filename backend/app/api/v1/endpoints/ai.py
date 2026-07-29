from __future__ import annotations

import contextvars as _contextvars
import time
import uuid
from collections.abc import AsyncIterator

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select

import uuid as _uuid

from app.api.v1.guards import ensure_member
from app.core.exceptions import AppError
from app.core.dependencies import CurrentUser, DbDep
from app.models.task import Task
from app.models.user import User
from app.repositories.content import ContentItemRepository, DecisionRepository
from app.schemas.content import ContentItemCreate, ContentItemResponse
from app.repositories.meeting import MeetingRepository
from app.repositories.usage import UsageRepository
from app.schemas.ai import (
    BriefingItem,
    BriefingResponse,
    CodeChatRequest,
    ContentGenerateRequest,
    DesignGenerateRequest,
    DocEditRequest,
)
from app.schemas.meeting import MeetingSummarizeRequest, MeetingSummarizeResponse
from app.services.ai.gemini import (
    FLASH,
    SSE_DONE,
    ai_enabled,
    ai_tokens_used,
    generate_json,
    generate_text,
    humanize_ai_error,
    parse_json,
    resolve_model,
    sse,
    stream_text,
)

router = APIRouter(tags=["ai"])

_SSE_MEDIA = "text/event-stream"

# Approximate credit cost per AI action, for usage metering.
_CREDIT_COST = {
    "ai_code": 2, "ai_content": 3, "ai_docs": 1,
    "ai_design": 5, "meeting_summary": 4, "briefing": 1, "voice": 4, "ai_email": 2,
    "decision_scan": 3, "automation": 1,
}


# The usage event created by the current request's _meter, so _flush_tokens can
# fill in the real token count once the AI call returns.
_current_usage_event: _contextvars.ContextVar[object | None] = _contextvars.ContextVar(
    "_current_usage_event", default=None
)


async def _meter(db, user: User, workspace_id: _uuid.UUID | None, feature: str) -> str:
    """Enforce the workspace's monthly AI credit limit, record usage, and return
    the workspace's selected Gemini model (Settings → AI → Default model).

    Enforcement raises an AppError (HTTP 403) when the plan's credits are spent,
    so this runs before any model call. Resets the per-request token counter;
    call `await _flush_tokens(db)` after a non-streaming AI call to persist the
    real Gemini token count onto the recorded event."""
    ai_tokens_used.set(0)
    _current_usage_event.set(None)
    if workspace_id is None:
        return FLASH
    from app.repositories.workspace import WorkspaceRepository
    from app.services import limits

    cost = _CREDIT_COST.get(feature, 1)
    ws = await WorkspaceRepository(db).get_by_id(workspace_id)
    model = resolve_model(ws.settings if ws is not None else None)
    if ws is not None:
        await limits.ensure_credits(db, ws, cost=cost)  # raises AppError when over limit
    try:
        event = await UsageRepository(db).record(
            workspace_id=workspace_id, user_id=user.id, feature=feature, credits=cost,
        )
        _current_usage_event.set(event)
    except Exception:
        pass
    return model


async def _flush_tokens(db) -> None:
    """Persist the real Gemini token count for this request onto its usage event."""
    event = _current_usage_event.get()
    tokens = ai_tokens_used.get()
    if event is not None and tokens:
        try:
            event.tokens = tokens
            await db.flush()
        except Exception:
            pass


def _stream(prompt: str, model: str = FLASH) -> StreamingResponse:
    async def gen() -> AsyncIterator[str]:
        try:
            async for delta in stream_text(prompt, model=model):
                yield sse({"delta": delta})
        except Exception as exc:  # provider / network / config failure
            # Emit a distinct error frame so the client shows an error state
            # rather than inserting the message as if it were generated content.
            yield sse({"error": humanize_ai_error(exc)})
        yield SSE_DONE

    return StreamingResponse(gen(), media_type=_SSE_MEDIA)


# ── Ask AI (command palette) ────────────────────────────────────────────────

from pydantic import BaseModel as _BaseModel


class AskRequest(_BaseModel):
    workspace_id: uuid.UUID
    question: str


class AskResponse(_BaseModel):
    answer: str
    ai: bool = False


@router.post("/ask", response_model=AskResponse)
async def ask_ai(body: AskRequest, current_user: CurrentUser, db: DbDep) -> AskResponse:
    """Answer a free-form question about the user's workspace (command palette)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, body.workspace_id, user)

    task_count = int(
        (await db.execute(
            select(func.count()).select_from(Task).where(Task.workspace_id == body.workspace_id)
        )).scalar() or 0
    )
    decisions = await DecisionRepository(db).list(body.workspace_id)
    meetings = await MeetingRepository(db).list(body.workspace_id)

    if not ai_enabled():
        return AskResponse(
            answer=(
                f"AI isn't configured, but here's what I can see: {task_count} tasks, "
                f"{len(decisions)} decisions and {len(meetings)} meetings in this workspace. "
                "Set GEMINI_API_KEY to enable full answers."
            ),
            ai=False,
        )
    try:
        model = await _meter(db, user, body.workspace_id, "briefing")
        prompt = (
            "You are FlowAI, a concise workspace assistant. Answer the user's question helpfully "
            "in 1-3 short sentences. Use the workspace context where relevant.\n"
            f"Workspace context: {task_count} tasks, {len(decisions)} decisions, {len(meetings)} meetings.\n"
            f"Question: {body.question}\nAnswer:"
        )
        answer = await generate_text(prompt, model=model)
        await _flush_tokens(db)
        return AskResponse(answer=answer or "I couldn't generate an answer just now.", ai=True)
    except Exception as exc:
        # Never leak the raw provider blob - classify into one plain-language line.
        return AskResponse(answer=humanize_ai_error(exc), ai=False)


# ── App Builder (Lovable-style: prompt → runnable React app files) ──────────

class AppBuildRequest(_BaseModel):
    workspace_id: uuid.UUID
    prompt: str
    files: dict[str, str] | None = None  # current files when iterating


class AppBuildResponse(_BaseModel):
    files: dict[str, str]
    note: str = ""


_APP_BUILD_SYSTEM = (
    "You are an expert React + Tailwind app builder (like Lovable). "
    "Return ONLY a JSON object, no markdown fences, shaped exactly:\n"
    '{"files": {"/App.js": "...", "/components/Example.js": "..."}, "note": "one sentence about what you built"}\n'
    "Rules:\n"
    "- Sandpack react template: /App.js MUST `export default function App()`. "
    "Imports between files use relative paths (./components/Example).\n"
    "- Style with Tailwind utility classes only (className) - Tailwind is preloaded. No CSS files, no external packages beyond react.\n"
    "- Make it genuinely beautiful: real layout, spacing, hover states, gradients where tasteful, "
    "realistic placeholder content. Interactive with React state where it makes sense.\n"
    "- 2-5 files max. Every import must resolve to a file you return. Keep total under 350 lines.\n"
    "- Working JavaScript only (no TypeScript)."
)


@router.post("/app-build", response_model=AppBuildResponse)
async def app_build(body: AppBuildRequest, current_user: CurrentUser, db: DbDep) -> AppBuildResponse:
    """Generate (or iterate on) a runnable React app from a prompt."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, body.workspace_id, user)
    if not ai_enabled():
        raise AppError("AI is not configured - set OPENAI_API_KEY in the backend .env.", 503)

    model = await _meter(db, user, body.workspace_id, "ai_code")
    parts = [_APP_BUILD_SYSTEM]
    if body.files:
        current = "\n\n".join(f"=== {path} ===\n{code}" for path, code in list(body.files.items())[:8])
        parts.append(f"The user's current app files:\n{current}\n\nApply this change, returning the COMPLETE updated file set:")
    else:
        parts.append("Build this app from scratch:")
    parts.append(body.prompt.strip())

    try:
        raw = await generate_text("\n\n".join(parts), model=model)
        data = parse_json(raw)
        files = data.get("files") or {}
        # Normalize: Sandpack paths must start with '/'
        files = {(p if p.startswith("/") else f"/{p}"): str(c) for p, c in files.items() if isinstance(c, str)}
        if "/App.js" not in files:
            raise ValueError("model returned no /App.js")
        await _flush_tokens(db)
        return AppBuildResponse(files=files, note=str(data.get("note") or ""))
    except AppError:
        raise
    except Exception as exc:
        raise AppError(humanize_ai_error(exc), 502)


# ── Morning briefing ────────────────────────────────────────────────────────

@router.get("/briefing", response_model=BriefingResponse)
async def briefing(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> BriefingResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    model = await _meter(db, user, workspace_id, "briefing")

    task_count = int(
        (
            await db.execute(
                select(func.count()).select_from(Task).where(Task.workspace_id == workspace_id)
            )
        ).scalar()
        or 0
    )
    decisions = await DecisionRepository(db).list(workspace_id)
    meetings = await MeetingRepository(db).list(workspace_id)
    scanned = task_count + len(decisions) + len(meetings)

    fallback = BriefingResponse(
        headline="Morning briefing",
        subtitle=f"FlowAI scanned {scanned} items across your workspace.",
        items=[
            BriefingItem(icon="alert", color="#fbbf24",
                         text=f"You have {task_count} tasks in this workspace - review priorities for today.",
                         actions=["View tasks"]),
            BriefingItem(icon="star", color="#34d399",
                         text=f"{len(decisions)} decisions are on record. Keep the team aligned.",
                         actions=["Open decisions"]),
            BriefingItem(icon="clock", color="#fb923c",
                         text=f"{len(meetings)} meetings tracked. Check upcoming agendas.",
                         actions=["View meetings"]),
        ],
        events_scanned=scanned,
    )

    if not ai_enabled():
        return fallback

    started = time.perf_counter()
    try:
        prompt = (
            "You are FlowAI, a workspace assistant writing a concise morning briefing. Given these "
            "workspace stats, write a JSON object with keys \"headline\" (string), \"subtitle\" "
            '(string), and "items" (array of exactly 3 objects each with "icon" (one of: alert, '
            'star, clock, smart, pr), "color" (hex), "text" (one sentence, may reference specifics), '
            'and "actions" (array of 1-2 short verbs chosen from: Reassign, Snooze, View, Nudge, '
            'Review)). '
            f"Stats: tasks={task_count}, decisions={len(decisions)}, meetings={len(meetings)}. "
            "Respond with ONLY the JSON."
        )
        data = await generate_json(prompt, model=model)
        await _flush_tokens(db)
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        items = [BriefingItem(**it) for it in data.get("items", [])][:3] or fallback.items
        return BriefingResponse(
            headline=data.get("headline", fallback.headline),
            subtitle=data.get("subtitle", fallback.subtitle),
            items=items,
            events_scanned=scanned,
            model=model,
            tokens=ai_tokens_used.get(),
            processing_ms=elapsed_ms,
            ai=True,
        )
    except Exception:
        return fallback


# ── AI Code assistant (SSE) ─────────────────────────────────────────────────

@router.post("/code/chat")
async def code_chat(body: CodeChatRequest, current_user: CurrentUser, db: DbDep) -> StreamingResponse:
    user: User = current_user  # type: ignore[assignment]
    model = await _meter(db, user, body.workspace_id, "ai_code")
    convo = "\n".join(f"{m.role}: {m.content}" for m in body.messages)
    prompt = (
        "You are an expert pair-programmer inside the FlowAI code editor. Be concise and practical.\n"
    )
    if body.file_name:
        prompt += f"\nCurrent file: {body.file_name}\n"
    if body.file_content:
        prompt += f"\n```\n{body.file_content}\n```\n"
    prompt += f"\nConversation so far:\n{convo}\n\nassistant:"
    return _stream(prompt, model)


# ── AI Code: inline completion (ghost text, Copilot-style) ───────────────────

def _strip_code_fence(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else ""
        if t.endswith("```"):
            t = t[: t.rfind("```")]
    return t


class CompleteRequest(_BaseModel):
    workspace_id: uuid.UUID
    language: str = "javascript"
    prefix: str          # code before the cursor
    suffix: str = ""     # code after the cursor


class CompleteResponse(_BaseModel):
    completion: str


@router.post("/code/complete", response_model=CompleteResponse)
async def code_complete(body: CompleteRequest, current_user: CurrentUser, db: DbDep) -> CompleteResponse:
    """Return an inline continuation for the cursor position (ghost text)."""
    user: User = current_user  # type: ignore[assignment]
    if not ai_enabled():
        return CompleteResponse(completion="")
    model = await _meter(db, user, body.workspace_id, "ai_code")
    prompt = (
        f"You are a {body.language} autocomplete engine. Continue the code at the <CURSOR> marker. "
        "Output ONLY the raw code that should be inserted at the cursor - no explanation, no markdown "
        "fences, no repetition of existing code. Keep it short (at most a few lines) and syntactically "
        "consistent with the surrounding code.\n\n"
        f"{body.prefix}<CURSOR>{body.suffix}"
    )
    try:
        text = await generate_text(prompt, model=model)
    except Exception:
        return CompleteResponse(completion="")
    await _flush_tokens(db)
    completion = _strip_code_fence(text)
    # Guard against the model echoing the marker or the prefix's last line.
    completion = completion.replace("<CURSOR>", "")
    return CompleteResponse(completion=completion[:600])


# ── AI Code: inline edit of a selection (Cmd+K, Cursor-style) ────────────────

class EditSelectionRequest(_BaseModel):
    workspace_id: uuid.UUID
    language: str = "javascript"
    selection: str
    instruction: str
    file_content: str = ""


class EditSelectionResponse(_BaseModel):
    code: str


@router.post("/code/edit-selection", response_model=EditSelectionResponse)
async def code_edit_selection(body: EditSelectionRequest, current_user: CurrentUser, db: DbDep) -> EditSelectionResponse:
    """Rewrite the selected code per an instruction; returns replacement code only."""
    user: User = current_user  # type: ignore[assignment]
    if not ai_enabled():
        raise AppError("AI is not configured.", 503)
    model = await _meter(db, user, body.workspace_id, "ai_code")
    prompt = (
        f"You are an expert {body.language} engineer editing code inside an IDE. Apply the "
        "instruction to the SELECTED code and return ONLY the replacement code - no explanation, "
        "no markdown fences. Preserve surrounding style and indentation.\n\n"
        + (f"Full file for context:\n{body.file_content}\n\n" if body.file_content else "")
        + f"Selected code:\n{body.selection}\n\nInstruction: {body.instruction}\n\nReplacement code:"
    )
    try:
        text = await generate_text(prompt, model=model)
    except Exception as exc:
        raise AppError(humanize_ai_error(exc), 502)
    await _flush_tokens(db)
    return EditSelectionResponse(code=_strip_code_fence(text))


# ── AI Content generation (SSE) ─────────────────────────────────────────────

@router.post("/content/generate")
async def content_generate(body: ContentGenerateRequest, current_user: CurrentUser, db: DbDep) -> StreamingResponse:
    user: User = current_user  # type: ignore[assignment]
    model = await _meter(db, user, body.workspace_id, "ai_content")
    keywords = ", ".join(body.keywords) if body.keywords else "none"
    prompt = (
        f"Write a {body.length} {body.type.replace('_', ' ')} in a {body.tone} tone.\n"
        f"Topic: {body.topic}\n"
        f"Target audience: {body.audience or 'general'}\n"
        f"Keywords to include: {keywords}\n"
        "Return well-formatted markdown only."
    )
    return _stream(prompt, model)


# ── Inline doc AI edit (SSE) ────────────────────────────────────────────────

@router.post("/docs/edit")
async def docs_edit(body: DocEditRequest, current_user: CurrentUser, db: DbDep) -> StreamingResponse:
    user: User = current_user  # type: ignore[assignment]
    model = await _meter(db, user, body.workspace_id, "ai_docs")
    prompt = (
        "Rewrite the following text per the instruction. Return ONLY the rewritten text.\n\n"
        f"Instruction: {body.instruction}\n\nText:\n{body.text}"
    )
    return _stream(prompt, model)


# ── Meeting summarization ───────────────────────────────────────────────────

@router.post("/meetings/summarize", response_model=MeetingSummarizeResponse)
async def meetings_summarize(
    body: MeetingSummarizeRequest, current_user: CurrentUser, db: DbDep
) -> MeetingSummarizeResponse:
    user: User = current_user  # type: ignore[assignment]
    model = await _meter(db, user, body.workspace_id, "meeting_summary")
    if not ai_enabled():
        first = body.transcript.strip().splitlines()[0:3]
        return MeetingSummarizeResponse(
            summary=" ".join(first) or "Meeting transcript received.",
            action_items=[],
            decisions=[],
        )
    prompt = (
        "You are an expert meeting analyst. Given the transcript, respond with ONLY a JSON object "
        'with keys: "summary" (3-5 sentences), "action_items" (array of objects with task, assignee, '
        'priority), and "decisions" (array of objects with title, category, rationale).\n\n'
        f"Transcript:\n{body.transcript}"
    )
    try:
        data = await generate_json(prompt, model=model)
        await _flush_tokens(db)
        return MeetingSummarizeResponse(
            summary=data.get("summary", ""),
            action_items=data.get("action_items", []),
            decisions=data.get("decisions", []),
        )
    except Exception:
        return MeetingSummarizeResponse(
            summary="Could not generate a summary from the transcript.",
            action_items=[],
            decisions=[],
        )


# ── AI Design generation (placeholder concepts) ─────────────────────────────

_NODE_TYPES = {
    "frame", "rect", "card", "text", "heading", "button", "input",
    "image", "badge", "avatar", "chart", "divider",
}


def _normalize_spec(data: dict, body: DesignGenerateRequest) -> dict:
    width = int(data.get("width") or 1200)
    height = int(data.get("height") or 760)
    nodes_in = data.get("nodes") if isinstance(data.get("nodes"), list) else []
    nodes: list[dict] = []
    for i, n in enumerate(nodes_in):
        if not isinstance(n, dict):
            continue
        t = str(n.get("type", "rect"))
        if t not in _NODE_TYPES:
            t = "rect"
        nodes.append({
            "id": str(n.get("id") or f"n{i}"),
            "type": t,
            "name": (str(n["name"])[:60] if n.get("name") else None),
            "group": (str(n["group"])[:40] if n.get("group") else None),
            "x": float(n.get("x", 0)),
            "y": float(n.get("y", 0)),
            "w": float(n.get("w", 120)),
            "h": float(n.get("h", 40)),
            "text": (str(n["text"]) if n.get("text") is not None else None),
            "bg": (str(n["bg"]) if n.get("bg") else None),
            "color": (str(n["color"]) if n.get("color") else None),
            "radius": float(n.get("radius", 8)),
            "fontSize": float(n["fontSize"]) if n.get("fontSize") else None,
            "fontWeight": int(n["fontWeight"]) if n.get("fontWeight") else None,
        })
    return {"title": str(data.get("title") or body.prompt[:60] or "Untitled design"),
            "style": body.style, "width": width, "height": height, "nodes": nodes,
            "placeholder": False}


def _fallback_spec(body: DesignGenerateRequest) -> dict:
    pal = body.colors or ["#15803d", "#0ea5e9", "#a855f7", "#f59e0b"]
    primary = pal[0]
    soft = "#ecfdf3"
    ink, mut, line, surf = "#0b1410", "#6a7570", "#e5e9e7", "#ffffff"
    W, H = 1200, 760
    n: list[dict] = [
        {"id": "bg", "type": "frame", "x": 0, "y": 0, "w": W, "h": H, "bg": "#f6f8f7"},
        {"id": "sidebar", "type": "rect", "x": 0, "y": 0, "w": 240, "h": H, "bg": surf},
        {"id": "sb-line", "type": "divider", "x": 240, "y": 0, "w": 1, "h": H, "bg": line},
        {"id": "logo-dot", "type": "rect", "x": 24, "y": 26, "w": 28, "h": 28, "bg": primary, "radius": 8},
        {"id": "logo", "type": "heading", "x": 62, "y": 29, "w": 150, "h": 24, "text": "Acme", "color": ink, "fontSize": 17, "fontWeight": 800},
        {"id": "nav1bg", "type": "rect", "x": 14, "y": 84, "w": 212, "h": 38, "bg": soft, "radius": 10},
        {"id": "nav1", "type": "text", "x": 34, "y": 95, "w": 150, "h": 16, "text": "Dashboard", "color": primary, "fontSize": 13, "fontWeight": 600},
        {"id": "nav2", "type": "text", "x": 34, "y": 137, "w": 150, "h": 16, "text": "Analytics", "color": mut, "fontSize": 13},
        {"id": "nav3", "type": "text", "x": 34, "y": 171, "w": 150, "h": 16, "text": "Customers", "color": mut, "fontSize": 13},
        {"id": "nav4", "type": "text", "x": 34, "y": 205, "w": 150, "h": 16, "text": "Reports", "color": mut, "fontSize": 13},
        {"id": "nav5", "type": "text", "x": 34, "y": 239, "w": 150, "h": 16, "text": "Settings", "color": mut, "fontSize": 13},
        {"id": "topbar", "type": "rect", "x": 240, "y": 0, "w": W - 240, "h": 64, "bg": surf},
        {"id": "top-line", "type": "divider", "x": 240, "y": 64, "w": W - 240, "h": 1, "bg": line},
        {"id": "search", "type": "input", "x": 268, "y": 16, "w": 320, "h": 34, "text": "Search…", "radius": 8},
        {"id": "pro", "type": "badge", "x": 1064, "y": 22, "w": 44, "h": 22, "text": "Pro", "bg": soft, "color": primary, "radius": 999},
        {"id": "ava", "type": "avatar", "x": 1124, "y": 14, "w": 36, "h": 36, "text": "TW", "bg": primary},
        {"id": "title", "type": "heading", "x": 268, "y": 92, "w": 460, "h": 34, "text": "Dashboard", "color": ink, "fontSize": 27, "fontWeight": 800},
        {"id": "sub", "type": "text", "x": 268, "y": 130, "w": 520, "h": 18, "text": "Welcome back - here's what's happening today.", "color": mut, "fontSize": 13},
        {"id": "newbtn", "type": "button", "x": 1040, "y": 96, "w": 120, "h": 40, "text": "+ New report", "bg": primary, "color": "#ffffff", "radius": 10, "fontSize": 13, "fontWeight": 600},
    ]
    kpis = [("Revenue", "$48.2k", "+12.4%"), ("Active users", "8,420", "+4.1%"), ("Orders", "1,204", "+9.8%"), ("Churn", "1.8%", "-0.6%")]
    for i, (label, value, trend) in enumerate(kpis):
        x = 268 + i * 226
        up = not trend.startswith("-")
        n += [
            {"id": f"k{i}", "type": "card", "x": x, "y": 168, "w": 210, "h": 110, "bg": surf, "radius": 14},
            {"id": f"k{i}l", "type": "text", "x": x + 18, "y": 184, "w": 170, "h": 14, "text": label, "color": mut, "fontSize": 12, "fontWeight": 500},
            {"id": f"k{i}v", "type": "heading", "x": x + 18, "y": 204, "w": 170, "h": 30, "text": value, "color": ink, "fontSize": 25, "fontWeight": 800},
            {"id": f"k{i}t", "type": "badge", "x": x + 18, "y": 244, "w": 54, "h": 20, "text": trend, "bg": (soft if up else "#fef2f2"), "color": (primary if up else "#c2410c"), "radius": 999},
        ]
    n += [
        {"id": "chartcard", "type": "card", "x": 268, "y": 300, "w": 660, "h": 296, "bg": surf, "radius": 14},
        {"id": "charth", "type": "heading", "x": 288, "y": 320, "w": 300, "h": 20, "text": "Revenue trend", "color": ink, "fontSize": 15, "fontWeight": 700},
        {"id": "chart", "type": "chart", "x": 288, "y": 356, "w": 620, "h": 216, "color": primary},
        {"id": "actcard", "type": "card", "x": 944, "y": 300, "w": 216, "h": 296, "bg": surf, "radius": 14},
        {"id": "acth", "type": "heading", "x": 964, "y": 320, "w": 180, "h": 20, "text": "Recent activity", "color": ink, "fontSize": 15, "fontWeight": 700},
    ]
    feed = [("BG", "Biplov merged PR #42"), ("DC", "Dikshanta added a doc"), ("KP", "Khushal closed 3 tasks"), ("SP", "Smarika shipped design")]
    for i, (ini, txt) in enumerate(feed):
        y = 356 + i * 56
        n += [
            {"id": f"f{i}a", "type": "avatar", "x": 964, "y": y, "w": 30, "h": 30, "text": ini, "bg": pal[i % len(pal)]},
            {"id": f"f{i}t", "type": "text", "x": 1004, "y": y + 6, "w": 150, "h": 16, "text": txt, "color": "#2f3a34", "fontSize": 12},
        ]
    return {"title": (body.prompt[:60] or "Dashboard"), "style": body.style,
            "width": W, "height": H, "nodes": n, "placeholder": True}


# ── AI Deck generation (slide outlines) ─────────────────────────────────────

_DECK_LAYOUTS = {"hero", "split", "stats", "team", "quote", "timeline", "comparison", "agenda", "closing"}


class DeckGenerateRequest(_BaseModel):
    workspace_id: uuid.UUID
    prompt: str
    theme: str = "clean"
    slides: int | None = None  # None = let the model decide (6-12)
    audience: str | None = None
    tone: str | None = None


def _fallback_deck(body: DeckGenerateRequest) -> dict:
    slides = [
        {"t": "FlowAI", "sub": "The AI workspace for fast-moving teams", "layout": "hero"},
        {"t": "The Problem", "sub": "Teams use 8+ tools - context is lost in switching", "layout": "split",
         "bullets": ["Context scattered across tools", "Meetings without follow-through", "AI bolted on, not built in"]},
        {"t": "Our Solution", "sub": "One workspace · AI-native · Chat, Tasks, Docs, Code, Automation", "layout": "split",
         "bullets": ["Single source of truth", "AI in every workflow", "Automations that act on decisions"]},
        {"t": "Market", "sub": "$54B productivity software · 18% YoY · AI-native is new", "layout": "stats",
         "stats": [{"value": "$54B", "label": "market"}, {"value": "18%", "label": "YoY growth"}, {"value": "New", "label": "AI-native category"}]},
        {"t": "Traction", "sub": "12K teams · 98% retention · 47 min saved daily", "layout": "stats",
         "stats": [{"value": "12K+", "label": "teams"}, {"value": "98%", "label": "retention"}, {"value": "47m", "label": "saved/day"}]},
        {"t": "Business Model", "sub": "Free → Pro → Business", "layout": "split",
         "bullets": ["Freemium bottoms-up adoption", "Per-seat Pro plan", "Business tier with SSO & audit"]},
        {"t": "Team", "sub": "The people building it", "layout": "team"},
        {"t": "The Ask", "sub": "Raising to scale go-to-market and hire AI talent", "layout": "hero"},
    ]
    count = body.slides or len(slides)
    return {"title": body.prompt[:60] or "Untitled deck", "slides": slides[:max(3, count)], "placeholder": True}


def _normalize_deck(data: dict, body: DeckGenerateRequest) -> dict:
    slides_in = data.get("slides") if isinstance(data.get("slides"), list) else []
    slides: list[dict] = []
    for s in slides_in:
        if not isinstance(s, dict):
            continue
        layout = str(s.get("layout") or "split")
        if layout not in _DECK_LAYOUTS:
            layout = "split"
        stats = [
            {"value": str(x.get("value", ""))[:16], "label": str(x.get("label", ""))[:44]}
            for x in (s.get("stats") or []) if isinstance(x, dict)
        ][:4]
        bullets = [str(b)[:160] for b in (s.get("bullets") or []) if isinstance(b, str)][:6]
        links = [
            {"label": str(x.get("label") or x.get("title") or x.get("url", ""))[:90], "url": str(x.get("url", ""))[:400]}
            for x in (s.get("links") or s.get("sources") or []) if isinstance(x, dict) and x.get("url")
        ][:4]
        img = s.get("image")
        slides.append({
            "t": str(s.get("t") or s.get("title") or "Untitled")[:90],
            "sub": str(s.get("sub") or s.get("subtitle") or "")[:220],
            "layout": layout, "stats": stats, "bullets": bullets, "links": links,
            "note": str(s.get("note") or s.get("notes") or "")[:600],
            "image": img if isinstance(img, str) and len(img) < 3_000_000 else None,
        })
    if not slides:
        return _fallback_deck(body)
    return {"title": str(data.get("title") or body.prompt[:60] or "Untitled deck"),
            "slides": slides, "placeholder": False}


@router.post("/design/deck")
async def design_deck(body: DeckGenerateRequest, current_user: CurrentUser, db: DbDep) -> dict:
    """Generate a slide-deck outline (titles, subtitles, layouts, stats, bullets)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, body.workspace_id, user)
    model = await _meter(db, user, body.workspace_id, "ai_design")
    if not ai_enabled():
        return _fallback_deck(body)
    count_rule = (
        f"Produce exactly {body.slides} slides." if body.slides
        else "Produce 8-12 slides, whatever best tells the story."
    )
    audience = f" Audience: {body.audience}." if body.audience else ""
    tone = f" Tone: {body.tone}." if body.tone else ""
    prompt = (
        "You are a world-class presentation designer and researcher (think Canva Magic + "
        "a McKinsey analyst). Output ONLY a JSON object for a slide deck.\n"
        'Schema: {"title": string, "slides": [{'
        '"t": string (punchy slide title, <= 9 words), '
        '"sub": string (one specific, information-rich sentence - NOT generic filler), '
        '"layout": "hero"|"split"|"stats"|"team"|"quote"|"timeline"|"comparison"|"agenda"|"closing", '
        '"stats": [{"value": string, "label": string}] (2-4, for numeric/market/traction slides), '
        '"bullets": [string] (3-5 concrete points; for timeline use "Year/Phase - what happened"; '
        'for comparison use "Us vs Them: ..."), '
        '"links": [{"label": string, "url": string}] (1-3 REAL, well-known canonical source URLs - '
        "official sites, Wikipedia, public reports - ONLY when you cite an external fact/figure; "
        "omit if you are not confident the URL is real), "
        '"note": string (1-2 sentence speaker note)}]}\n'
        "RULES:\n"
        "- Pull EVERY specific (names, numbers, dates, competitors, features) from the user's request; "
        "do not invent a generic company. If the request implies real market data, use realistic figures "
        "and cite a source link.\n"
        '- First slide "hero" (the title). Last slide "closing" (summary / call to action).\n'
        "- VARY layouts across the deck - never repeat the same layout more than twice in a row. Use "
        '"agenda" early, "stats" for metrics, "timeline" for roadmap/history, "comparison" for '
        'competitors/before-after, "quote" for a testimonial or vision statement, "team" if a team is relevant.\n'
        "- Every slide must carry real, prompt-specific content - no lorem ipsum, no placeholders.\n"
        f"{count_rule}{audience}{tone}\n"
        f"Visual theme: {body.theme}.\nDeck request: {body.prompt}\n"
        "Respond with ONLY the JSON."
    )
    try:
        data = await generate_json(prompt, model=model)
        await _flush_tokens(db)
        return _normalize_deck(data, body)
    except Exception:
        return _fallback_deck(body)


@router.post("/design/generate")
async def design_generate(body: DesignGenerateRequest, current_user: CurrentUser, db: DbDep) -> dict:
    """Return an *editable* design spec (movable layers), not a flat image."""
    user: User = current_user  # type: ignore[assignment]
    model = await _meter(db, user, body.workspace_id, "ai_design")
    if ai_enabled():
        palette = ", ".join(body.colors) if body.colors else "choose a modern accent yourself"
        prompt = (
            "You are an award-winning senior product designer (Dribbble / Mobbin quality). Output ONLY a "
            "JSON object describing a STRIKING, modern, production-grade UI mockup on a 1200x760 frame. "
            "It must look like a real, beautifully crafted product screen - never a plain gray wireframe.\n"
            'Schema: {"title": string, "width": 1200, "height": 760, "nodes": [{"id": string, '
            '"name": string (human label for the layers panel), "group": string (section, e.g. "Sidebar", '
            '"Hero", "KPIs", "Chart"), '
            '"type": "frame"|"rect"|"card"|"text"|"heading"|"button"|"input"|"image"|"badge"|"avatar"|"chart"|"divider", '
            '"x": number, "y": number, "w": number, "h": number, "text"?: string, '
            '"bg"?: string (hex OR a CSS gradient, e.g. "linear-gradient(135deg,#6366f1,#8b5cf6)"), '
            '"color"?: hex, "radius"?: number, "fontSize"?: number, "fontWeight"?: number}]}\n'
            "DESIGN BRIEF - make it genuinely modern and professional:\n"
            "1. Commit to ONE bold, tasteful ACCENT color used deliberately (primary buttons, active nav, key "
            "numbers, highlights); keep everything else neutral. If no palette is given, pick a modern accent "
            "(indigo #6366f1, violet #7c3aed, emerald #10b981, blue #2563eb, or rose #f43f5e).\n"
            "2. Include at least ONE rich focal surface with a GRADIENT bg (a hero banner, an upgrade/CTA card, "
            "or a highlighted metric) so the screen has a clear visual anchor. Use white text on it.\n"
            "3. Strong hierarchy: a large H1 (28-36px, weight 800), section headings (15-18px, 700), body in "
            "neutral gray (#6b7280), tiny uppercase letter-spaced labels (11-12px).\n"
            "4. Real, product-SPECIFIC content from the request - real feature names, realistic numbers, real "
            "microcopy. No 'Lorem', no empty gray rectangles, no generic filler.\n"
            "5. Cards with soft depth, 12-20px radius, generous padding (20-28px), 20-32px gaps. Align every "
            "element to an 8px grid; nothing overlaps; keep a comfortable outer margin.\n"
            "6. Polish details that sell it: a KPI row (big value 'heading' + colored trend 'badge'), a 'chart', "
            "an avatar stack/list, pill 'badge's, a search 'input', and a prominent primary CTA 'button'.\n"
            "7. Compose for the DEVICE: SaaS app = sidebar + topbar + content; mobile = ONE centered ~390px "
            "column with a header and stacked cards; landing page = hero + feature grid + CTA band; dashboard "
            "= KPI grid + charts + activity.\n"
            "Give every node a meaningful `name` and `group` (Figma-style layers). First node is a full-frame "
            "'frame' with a soft light (or on-brand) background.\n"
            f"Style: {body.style}. Product: {body.prompt}. Accent palette: {palette}. "
            "Produce 30-48 well-composed nodes. Respond with ONLY the JSON."
        )
        try:
            data = await generate_json(prompt, model=model)
            await _flush_tokens(db)
            spec = _normalize_spec(data, body)
            if spec["nodes"]:
                return spec
        except Exception:
            pass
    return _fallback_spec(body)


# ── AI Design/Deck conversational editing ────────────────────────────────────

class DesignEditRequest(_BaseModel):
    workspace_id: uuid.UUID
    spec: dict
    instruction: str


class DeckEditRequest(_BaseModel):
    workspace_id: uuid.UUID
    deck: dict
    instruction: str


@router.post("/design/edit")
async def design_edit(body: DesignEditRequest, current_user: CurrentUser, db: DbDep) -> dict:
    """Apply a natural-language change to an existing design spec and return the
    complete updated spec (the design's chat-to-edit conversation)."""
    import json as _json
    from types import SimpleNamespace

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, body.workspace_id, user)
    if not ai_enabled():
        raise AppError("Conversational editing needs GEMINI_API_KEY on the backend.", 503)
    model = await _meter(db, user, body.workspace_id, "ai_design")
    current = _json.dumps({"title": body.spec.get("title"), "width": body.spec.get("width", 1200),
                           "height": body.spec.get("height", 760), "nodes": body.spec.get("nodes", [])})[:14000]
    prompt = (
        "You are a senior product designer editing an existing UI mockup. Apply the user's change and "
        "return the COMPLETE updated design as JSON, SAME schema "
        '({"title","width":1200,"height":760,"nodes":[{"id","name","group","type","x","y","w","h",'
        '"text","bg","color","radius","fontSize","fontWeight"}]}). Preserve elements the user did NOT '
        "ask to change (keep their ids). Keep it modern and professional - strong hierarchy, one deliberate "
        "accent, at least one gradient focal surface; `bg` may be a hex OR a CSS gradient. Keep everything on "
        "the 1200x760 frame, aligned to an 8px grid, non-overlapping.\n"
        "CURRENT DESIGN:\n" + current + f"\nCHANGE: {body.instruction}\nRespond with ONLY the JSON."
    )
    try:
        data = await generate_json(prompt, model=model)
        await _flush_tokens(db)
        shim = SimpleNamespace(style=body.spec.get("style") or "Minimal", prompt=body.instruction)
        spec = _normalize_spec(data, shim)  # type: ignore[arg-type]
        if spec["nodes"]:
            return spec
    except Exception:
        pass
    raise AppError("Could not apply that change - try rephrasing.", 502)


@router.post("/design/deck/edit")
async def deck_edit(body: DeckEditRequest, current_user: CurrentUser, db: DbDep) -> dict:
    """Apply a natural-language change to an existing deck and return the updated deck."""
    import json as _json
    from types import SimpleNamespace

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, body.workspace_id, user)
    if not ai_enabled():
        raise AppError("Conversational editing needs GEMINI_API_KEY on the backend.", 503)
    model = await _meter(db, user, body.workspace_id, "ai_design")
    current = _json.dumps({"title": body.deck.get("title"), "slides": body.deck.get("slides", [])})[:14000]
    prompt = (
        "You are editing an existing slide deck. Apply the user's change and return the COMPLETE updated "
        'deck as JSON, SAME schema ({"title","slides":[{"t","sub","layout","stats","bullets","links","note"}]}). '
        "Preserve slides the user did NOT ask to change. Keep content specific, real and prompt-relevant; "
        "vary layouts. Valid layouts: hero, split, stats, team, quote, timeline, comparison, agenda, closing.\n"
        "CURRENT DECK:\n" + current + f"\nCHANGE: {body.instruction}\nRespond with ONLY the JSON."
    )
    try:
        data = await generate_json(prompt, model=model)
        await _flush_tokens(db)
        shim = SimpleNamespace(prompt=body.instruction, slides=None, theme="clean", audience=None, tone=None)
        deck = _normalize_deck(data, shim)  # type: ignore[arg-type]
        if deck["slides"]:
            return deck
    except Exception:
        pass
    raise AppError("Could not apply that change - try rephrasing.", 502)


# ── AI Content Studio: voice generation (ElevenLabs) ─────────────────────────

class VoicesResponse(_BaseModel):
    enabled: bool
    voices: list[dict]


@router.get("/voices", response_model=VoicesResponse)
async def ai_voices(current_user: CurrentUser, db: DbDep) -> VoicesResponse:
    """Available text-to-speech voices. `enabled` is False when ElevenLabs is
    not configured (the UI then shows a 'not configured' state)."""
    from app.services.ai.voice import list_voices, voice_enabled

    return VoicesResponse(enabled=voice_enabled(), voices=await list_voices())


class VoiceRequest(_BaseModel):
    workspace_id: _uuid.UUID
    text: str
    voice_id: str
    # Optional ElevenLabs voice controls (the studio's advanced settings).
    model_id: str | None = None
    stability: float | None = None
    similarity_boost: float | None = None
    style: float | None = None
    use_speaker_boost: bool | None = None
    speed: float | None = None


def _clamp(v: float | None, lo: float, hi: float, default: float) -> float:
    if v is None:
        return default
    return max(lo, min(hi, float(v)))


@router.post("/voice")
async def ai_voice(body: VoiceRequest, current_user: CurrentUser, db: DbDep):
    """Generate speech from text with the selected voice; returns MP3 audio.
    Metered against the workspace's AI credits like every other AI feature."""
    from fastapi.responses import Response

    from app.services.ai.voice import synthesize, voice_enabled

    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, body.workspace_id, user)

    if not voice_enabled():
        raise AppError("Voice generation is not configured (set ELEVENLABS_API_KEY).", 503)
    text = (body.text or "").strip()
    if not text:
        raise AppError("Enter some text to turn into speech.", 422)
    if len(text) > 5000:
        raise AppError("Text is too long - keep voiceovers under 5,000 characters.", 422)

    settings = {
        "stability": _clamp(body.stability, 0.0, 1.0, 0.5),
        "similarity_boost": _clamp(body.similarity_boost, 0.0, 1.0, 0.75),
        "style": _clamp(body.style, 0.0, 1.0, 0.0),
        "use_speaker_boost": True if body.use_speaker_boost is None else bool(body.use_speaker_boost),
        "speed": _clamp(body.speed, 0.7, 1.2, 1.0),
    }

    # Meter first so an over-limit workspace can't spend the ElevenLabs quota.
    await _meter(db, user, body.workspace_id, "voice")
    try:
        audio = await synthesize(text, body.voice_id, settings=settings, model_id=body.model_id)
    except Exception as exc:  # noqa: BLE001
        raise AppError(humanize_ai_error(exc), 502)

    return Response(
        content=audio,
        media_type="audio/mpeg",
        headers={"Content-Disposition": 'inline; filename="flowai-voiceover.mp3"'},
    )


# ── AI Content Studio: saved library ─────────────────────────────────────────

@router.get("/content/items", response_model=list[ContentItemResponse])
async def list_content_items(
    current_user: CurrentUser,
    db: DbDep,
    workspace_id: _uuid.UUID = Query(...),
    kind: str | None = None,
) -> list[ContentItemResponse]:
    """The workspace's saved AI Content Studio library (drafts + voice scripts)."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    items = await ContentItemRepository(db).list(workspace_id, kind=kind)
    return [ContentItemResponse.model_validate(i) for i in items]


@router.post("/content/items", response_model=ContentItemResponse, status_code=201)
async def save_content_item(
    body: ContentItemCreate, current_user: CurrentUser, db: DbDep, workspace_id: _uuid.UUID = Query(...)
) -> ContentItemResponse:
    """Save a generated draft or voice script to the workspace's library."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    payload = body.model_dump()
    text = (payload.get("body") or "").strip()
    word_count = len(text.split()) if text else 0
    item = await ContentItemRepository(db).create(
        workspace_id=workspace_id, author_id=user.id, word_count=word_count, **payload
    )
    return ContentItemResponse.model_validate(item)


@router.delete("/content/items/{item_id}", status_code=204)
async def delete_content_item(item_id: _uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = ContentItemRepository(db)
    item = await repo.get(item_id)
    if item is None:
        raise AppError("Content item not found.", 404)
    await ensure_member(db, item.workspace_id, user)
    await repo.delete(item)


# ── AI email composition ────────────────────────────────────────────────────

@router.post("/email/compose")
async def email_compose(body: dict, current_user: CurrentUser, db: DbDep) -> dict:
    """Draft an email from a short prompt.

    Returns the field values for the requested design (subject/heading/body/CTA/…)
    as JSON, so the composer can drop them straight into the editor rather than
    making the user paste prose. Metered as `ai_email`.
    """
    user: User = current_user  # type: ignore[assignment]
    ws_id = body.get("workspace_id")
    prompt = (body.get("prompt") or "").strip()
    if not prompt:
        raise AppError("Describe the email you want.", 422)

    design = body.get("design") or "announcement"
    tone = body.get("tone") or "friendly"
    audience = body.get("audience") or "the recipient"

    model = await _meter(db, user, _uuid.UUID(str(ws_id)) if ws_id else None, "ai_email")

    # Field set per design - keep in sync with lib/email-templates.ts.
    field_map = {
        "announcement": ["preheader", "heading", "body", "ctaLabel", "ctaUrl"],
        "personal": ["preheader", "body", "signoff"],
        "newsletter": ["preheader", "heading", "body", "items", "ctaLabel", "ctaUrl"],
        "product-update": ["preheader", "heading", "body", "items", "ctaLabel", "ctaUrl"],
        "welcome": ["preheader", "heading", "body", "ctaLabel", "ctaUrl"],
        "payment-reminder": ["preheader", "heading", "amount", "due", "body", "ctaLabel", "ctaUrl"],
        "proposal": ["preheader", "heading", "body", "items", "signoff", "ctaLabel", "ctaUrl"],
        "event-invite": ["preheader", "heading", "date", "time", "location", "body", "ctaLabel", "ctaUrl"],
        "nudge": ["preheader", "heading", "body", "ctaLabel", "ctaUrl"],
        "thank-you": ["preheader", "heading", "body", "signoff"],
    }
    fields = field_map.get(design, field_map["announcement"])

    keys = ", ".join(["subject"] + fields)
    ai_prompt = (
        "You are an expert email copywriter. Draft one email.\n"
        f"Goal: {prompt}\n"
        f"Tone: {tone}. Audience: {audience}.\n\n"
        f"Return ONLY a JSON object with exactly these keys: {keys}.\n"
        "Rules:\n"
        "- `subject` is the email subject line (max 70 chars, no emoji spam).\n"
        "- `preheader` is the inbox preview line (max 90 chars).\n"
        "- `body` is the main copy; separate paragraphs with a blank line. "
        "Address the reader as {{name}}.\n"
        "- `items`, if present, is newline-separated lines in the form 'Title - detail'.\n"
        "- `ctaLabel` is 2-4 words. `ctaUrl` must be exactly 'https://'.\n"
        "- Write natural prose. No markdown, no placeholders other than "
        "{{name}} and {{workspace}}."
    )
    try:
        data = await generate_json(ai_prompt, model=model)
    except Exception as exc:
        raise AppError(humanize_ai_error(exc), 502)
    await _flush_tokens(db)

    subject = str(data.get("subject") or "").strip()
    values = {k: ("" if data.get(k) is None else str(data.get(k))) for k in fields}
    return {"subject": subject, "values": values, "design": design}
