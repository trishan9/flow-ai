from __future__ import annotations

"""Real automation executor.

Walks the workflow graph (nodes + edges) from its trigger nodes and executes
each node for real:

- trigger nodes (webhook/form/schedule/stripe/esewa/github) capture the payload
- claude/openai nodes call the workspace's Gemini model (metered like every
  other AI feature)
- filter nodes evaluate their condition against the run context and can cut
  their branch
- task nodes create a real FlowAI task
- email nodes deliver a real in-app notification
- slack/discord nodes POST to the workspace's connected webhook
- http nodes make a real outgoing request (loopback/private hosts blocked)

Anything not yet supported is logged as `skipped`, never faked as success.
"""

import asyncio
import html as _html
import io
import json as _json
import re
import time
import uuid
from collections import deque
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.automation import Automation
from app.models.integration import IntegrationConnection
from app.core.config import settings
from app.core.crypto import decrypt_secret
from app.models.user import User
from app.repositories.notification import ActivityRepository
from app.repositories.task import TaskRepository
from app.repositories.user import UserRepository
from app.services.ai.gemini import generate_text
from app.services.auth.email import send_raw_email
from app.services.github import GitHubClient, GitHubError
from app.services.integrations import IntegrationError, linear_create_issue, slack_post
from app.services.notify import notify

# "github" is a trigger only when it has no incoming edges; as an action it
# creates a real issue (see run_node).
TRIGGER_TYPES = {"webhook", "form", "schedule", "stripe", "esewa"}
AI_TYPES = {"claude", "openai", "gemini"}

_TEMPLATE = re.compile(r"\{\{\s*([\w.]+)\s*\}\}")


def _lookup(ctx: dict, path: str) -> Any:
    cur: Any = ctx
    for part in path.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            return None
    return cur


def _interp(text: str, ctx: dict) -> str:
    def repl(m: re.Match) -> str:
        val = _lookup(ctx, m.group(1))
        return "" if val is None else str(val)
    return _TEMPLATE.sub(repl, text or "")


async def _run_openai(system: str, prompt: str, model: str | None, api_key: str = "") -> tuple[str, str]:
    """OpenAI node - official SDK, using the node's own key when provided."""
    key = api_key or settings.openai_api_key
    if not key:
        raise RuntimeError("No OpenAI API key - add one on this node (or set OPENAI_API_KEY)")
    from openai import AsyncOpenAI

    mdl = (model or settings.openai_model or "gpt-4o-mini").strip()
    client = AsyncOpenAI(api_key=key)
    messages: list[dict] = []
    if system.strip():
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})
    resp = await client.chat.completions.create(model=mdl, messages=messages, temperature=0.4)
    return (resp.choices[0].message.content or "").strip(), f"OpenAI {mdl}"


async def _run_claude(system: str, prompt: str, model: str | None, api_key: str = "") -> tuple[str, str]:
    """Claude node - official Anthropic SDK, using the node's own key when provided."""
    key = api_key or settings.anthropic_api_key
    if not key:
        raise RuntimeError("No Anthropic API key - add one on this node")
    from anthropic import AsyncAnthropic

    mdl = (model or settings.anthropic_model or "claude-sonnet-5").strip()
    client = AsyncAnthropic(api_key=key)
    kwargs: dict = {"model": mdl, "max_tokens": 2048, "messages": [{"role": "user", "content": prompt}]}
    if system.strip():
        kwargs["system"] = system
    msg = await client.messages.create(**kwargs)
    text = "".join(getattr(b, "text", "") for b in msg.content)
    return text.strip(), f"Claude {mdl}"


def _step_content(data: dict, ctx: dict, key: str = "body") -> str:
    """Interpolated content for a step, defaulting to the latest AI output."""
    text = _interp(str(data.get(key, "")), ctx).strip()
    return text or str(ctx.get("ai", {}).get("output", "")).strip()


async def _run_doc(db: AsyncSession, automation, user, data: dict, ctx: dict) -> tuple[str, dict]:
    """Write into FlowAI Docs - create a new page or append to an existing one."""
    from app.repositories.content import DocumentRepository

    repo = DocumentRepository(db)
    title = _interp(str(data.get("title", "")), ctx).strip() or f"{automation.name} - {datetime.now(timezone.utc):%d %b %Y}"
    body = _step_content(data, ctx)
    if not body:
        raise RuntimeError("Nothing to write - set body text or put an AI step before this one")

    blocks = [
        {"id": uuid.uuid4().hex[:8], "type": "p", "text": line}
        for line in body.split("\n") if line.strip()
    ] or [{"id": uuid.uuid4().hex[:8], "type": "p", "text": body}]

    doc_id = _interp(str(data.get("docId", "")), ctx).strip()
    if doc_id:
        try:
            doc = await repo.get(uuid.UUID(doc_id))
        except ValueError:
            doc = None
        if doc is None:
            raise RuntimeError("That document ID doesn't exist in this workspace")
        existing = (doc.content or {}).get("blocks") or []
        await repo.update(doc, {"content": {"blocks": [*existing, *blocks]}})
        return f"Appended {len(blocks)} block(s) to “{doc.title}”", {"doc_id": str(doc.id), "title": doc.title}

    doc = await repo.create(
        workspace_id=automation.workspace_id, author_id=user.id,
        title=title[:300], content={"blocks": blocks},
    )
    return f"Created doc “{doc.title}”", {"doc_id": str(doc.id), "title": doc.title}


async def _run_file(db: AsyncSession, automation, user, data: dict, ctx: dict) -> tuple[str, dict]:
    """Save content into the FlowAI Files space, as Markdown/text or a PDF."""
    from app.models.file import WorkspaceFile
    from app.services import uploads

    body = _step_content(data, ctx)
    if not body:
        raise RuntimeError("Nothing to save - set content or put an AI step before this one")
    fmt = (data.get("format") or "md").lower()
    base = _interp(str(data.get("filename", "")), ctx).strip() or f"{automation.name}"
    base = re.sub(r"[^A-Za-z0-9._-]+", "-", base).strip("-") or "automation-output"

    if fmt == "pdf":
        payload = await asyncio.to_thread(_text_pdf_bytes, base.replace("-", " "), body)
        filename, ctype = f"{base}.pdf", "application/pdf"
    else:
        payload = body.encode("utf-8")
        filename, ctype = f"{base}.md", "text/markdown"

    url = await asyncio.to_thread(uploads.save_local_file, payload, filename)
    row = WorkspaceFile(
        workspace_id=automation.workspace_id, uploaded_by=user.id,
        name=filename, url=url, content_type=ctype, size=len(payload),
    )
    db.add(row)
    await db.flush()
    return f"Saved {filename} to Files", {"file_id": str(row.id), "name": filename, "url": url, "bytes": len(payload)}


def _text_pdf_bytes(title: str, body: str) -> bytes:
    """Minimal, dependency-light PDF (ReportLab-free) for automation output."""
    from reportlab.lib.pagesizes import A4  # type: ignore
    from reportlab.lib.units import mm  # type: ignore
    from reportlab.pdfgen import canvas as _canvas  # type: ignore

    buf = io.BytesIO()
    c = _canvas.Canvas(buf, pagesize=A4)
    w, h = A4
    y = h - 25 * mm
    c.setFont("Helvetica-Bold", 16)
    c.drawString(20 * mm, y, title[:80])
    y -= 12 * mm
    c.setFont("Helvetica", 10.5)
    for para in body.split("\n"):
        for line in _wrap(para, 95) or [""]:
            if y < 20 * mm:
                c.showPage(); c.setFont("Helvetica", 10.5); y = h - 20 * mm
            c.drawString(20 * mm, y, line)
            y -= 6 * mm
    c.save()
    return buf.getvalue()


def _wrap(text: str, width: int) -> list[str]:
    out, line = [], ""
    for word in text.split():
        if len(line) + len(word) + 1 > width:
            out.append(line); line = word
        else:
            line = f"{line} {word}".strip()
    if line:
        out.append(line)
    return out


async def _run_chat(db: AsyncSession, automation, user, data: dict, ctx: dict) -> tuple[str, dict]:
    """Post a message into a FlowAI workspace chat channel."""
    from app.repositories.chat import ChatRepository

    repo = ChatRepository(db)
    body = _step_content(data, ctx, "message")
    if not body:
        raise RuntimeError("Nothing to post - set a message or put an AI step before this one")

    wanted = _interp(str(data.get("channel", "")), ctx).strip().lstrip("#").lower()
    channels = await repo.list_channels(automation.workspace_id)
    channels = [c for c in channels if (c.kind or "channel") != "dm"]
    if not channels:
        raise RuntimeError("This workspace has no chat channels yet")
    target = next((c for c in channels if c.name.lower() == wanted), None) if wanted else None
    if target is None:
        target = next((c for c in channels if c.name.lower() in ("general", "random")), channels[0])

    msg = await repo.create_message(
        channel_id=target.id, sender_id=user.id, content=body[:4000],
        attachments=[], reactions={}, is_ai=True,
    )
    return f"Posted to #{target.name}", {"channel": target.name, "message_id": str(msg.id)}


async def _run_voice(db: AsyncSession, automation, user, data: dict, ctx: dict) -> tuple[str, dict]:
    """Voice agent - turns the step's text (usually an AI step's output) into a
    real MP3 via ElevenLabs and stores it in Files so later steps can email or
    share it. The URL lands in {{voice.url}}."""
    from app.models.file import WorkspaceFile
    from app.services import uploads
    from app.services.ai.voice import list_voices, synthesize, voice_enabled

    if not voice_enabled():
        raise RuntimeError("Voice generation isn't configured - set ELEVENLABS_API_KEY in the backend .env")

    script = _step_content(data, ctx, "script")
    if not script:
        raise RuntimeError("Nothing to speak - set a script or put an AI step before this one")
    if len(script) > 5000:
        script = script[:5000]

    voice_id = (data.get("voiceId") or "").strip()
    if not voice_id:
        voices = await list_voices()
        if not voices:
            raise RuntimeError("No ElevenLabs voices available for this key")
        voice_id = voices[0]["voice_id"]

    settings_override = {
        "stability": float(data.get("stability") or 0.5),
        "similarity_boost": float(data.get("similarity") or 0.75),
        "speed": float(data.get("speed") or 1.0),
    }
    audio = await synthesize(script, voice_id, settings=settings_override, model_id=data.get("model") or None)

    base = _interp(str(data.get("filename", "")), ctx).strip() or f"{automation.name}-voiceover"
    base = re.sub(r"[^A-Za-z0-9._-]+", "-", base).strip("-") or "voiceover"
    filename = f"{base}.mp3"

    url = await asyncio.to_thread(uploads.save_local_file, audio, filename)
    row = WorkspaceFile(
        workspace_id=automation.workspace_id, uploaded_by=user.id,
        name=filename, url=url, content_type="audio/mpeg", size=len(audio),
    )
    db.add(row)
    await db.flush()
    return (
        f"Generated {filename} ({len(audio) // 1024} KB) and saved it to Files",
        {"url": url, "name": filename, "bytes": len(audio), "voice_id": voice_id, "chars": len(script)},
    )


async def _run_notion(data: dict, ctx: dict) -> tuple[str, dict]:
    """Notion node - official notion-client SDK with the node's own integration
    token. Appends a page to a database, or a block to a page."""
    from notion_client import AsyncClient

    token = decrypt_secret(data.get("apiKey") or "")
    if not token:
        raise RuntimeError("No Notion token - create an internal integration at notion.so/my-integrations and paste its secret on this node")
    target = _interp(str(data.get("target", "")), ctx).strip().replace("-", "")
    if not target:
        raise RuntimeError("Set the Notion database or page ID on this node")
    title = _interp(str(data.get("title", "")), ctx).strip() or "From FlowAI automation"
    body = _interp(str(data.get("body", "")), ctx).strip()

    client = AsyncClient(auth=token)
    if (data.get("mode") or "database") == "database":
        # Notion requires the DB's actual title-property name.
        db = await client.databases.retrieve(database_id=target)
        title_prop = next((k for k, v in db.get("properties", {}).items() if v.get("type") == "title"), "Name")
        page = await client.pages.create(
            parent={"database_id": target},
            properties={title_prop: {"title": [{"text": {"content": title[:200]}}]}},
            children=([{"object": "block", "type": "paragraph",
                        "paragraph": {"rich_text": [{"type": "text", "text": {"content": body[:1900]}}]}}] if body else []),
        )
        return f"Created Notion page “{title}”", {"page_id": page.get("id"), "url": page.get("url")}

    block = await client.blocks.children.append(block_id=target, children=[
        {"object": "block", "type": "paragraph",
         "paragraph": {"rich_text": [{"type": "text", "text": {"content": (f"{title}\n{body}" if body else title)[:1900]}}]}},
    ])
    return "Appended a block to the Notion page", {"results": len(block.get("results", []))}


async def _run_sheets(data: dict, ctx: dict) -> tuple[str, dict]:
    """Google Sheets node - gspread with a service-account JSON pasted on the node.
    (The workspace's Drive OAuth is drive.readonly, so it cannot write.)"""
    import json as _json

    import gspread
    from google.oauth2.service_account import Credentials

    raw = decrypt_secret(data.get("serviceAccount") or "")
    if not raw:
        raise RuntimeError("Paste a Google service-account JSON on this node, and share the sheet with its client_email")
    try:
        info = _json.loads(raw)
    except ValueError:
        raise RuntimeError("That service-account value isn't valid JSON")

    sheet_id = _interp(str(data.get("sheetId", "")), ctx).strip()
    if not sheet_id:
        raise RuntimeError("Set the spreadsheet ID or URL on this node")
    if "/d/" in sheet_id:  # accept a full URL
        sheet_id = sheet_id.split("/d/")[1].split("/")[0]

    creds = Credentials.from_service_account_info(
        info, scopes=["https://www.googleapis.com/auth/spreadsheets"],
    )
    row = [_interp(c.strip(), ctx) for c in str(data.get("row", "")).split(",") if c.strip()]
    if not row:
        row = [str(ctx.get("ai", {}).get("output", ""))[:500] or _json.dumps(ctx.get("trigger", {}))[:500]]
    tab = _interp(str(data.get("tab", "")), ctx).strip()

    def _append() -> int:
        gc = gspread.authorize(creds)
        sh = gc.open_by_key(sheet_id)
        ws = sh.worksheet(tab) if tab else sh.sheet1
        ws.append_row(row, value_input_option="USER_ENTERED")
        return ws.row_count

    rows = await asyncio.to_thread(_append)
    return f"Appended a row to {tab or 'the first sheet'}", {"values": row, "row_count": rows}


async def _run_figma(data: dict, ctx: dict) -> tuple[str, dict]:
    """Figma node - REST API with the node's personal access token (Figma has no
    official Python SDK, so this is a thin, documented HTTP call)."""
    token = decrypt_secret(data.get("apiKey") or "")
    if not token:
        raise RuntimeError("No Figma token - create a personal access token in Figma → Settings and paste it on this node")
    file_key = _interp(str(data.get("fileKey", "")), ctx).strip()
    if "/file/" in file_key or "/design/" in file_key:
        parts = file_key.split("/")
        file_key = parts[parts.index("file" if "/file/" in file_key else "design") + 1]
    if not file_key:
        raise RuntimeError("Set the Figma file key or URL on this node")

    action = data.get("action") or "get_file"
    headers = {"X-Figma-Token": token}
    async with httpx.AsyncClient(timeout=25) as client:
        if action == "comment":
            msg = _interp(str(data.get("message", "")), ctx).strip() or str(ctx.get("ai", {}).get("output", ""))[:500]
            if not msg:
                raise RuntimeError("Nothing to post - set a comment message")
            r = await client.post(f"https://api.figma.com/v1/files/{file_key}/comments",
                                  headers=headers, json={"message": msg[:1000]})
            r.raise_for_status()
            return "Posted a Figma comment", {"comment_id": r.json().get("id")}
        r = await client.get(f"https://api.figma.com/v1/files/{file_key}", headers=headers)
        r.raise_for_status()
        j = r.json()
        return f"Read Figma file “{j.get('name')}”", {"name": j.get("name"), "lastModified": j.get("lastModified")}


async def _run_drive(db: AsyncSession, workspace_id: uuid.UUID, data: dict, ctx: dict) -> tuple[str, dict]:
    """Google Drive node - reuses the workspace's existing Drive OAuth connection
    (drive.readonly), so it lists/searches rather than writes."""
    conn = await _connection(db, workspace_id, "gdrive")
    if conn is None:
        raise RuntimeError("Google Drive isn't connected - connect it on the Integrations page")
    from app.services.gdrive import DriveClient

    q = _interp(str(data.get("query", "")), ctx).strip()
    client = DriveClient(conn.access_token, conn.refresh_token)
    files = await client.list_files(q or None)
    if getattr(client, "token_updated", None):
        conn.access_token = client.token_updated
        await db.flush()
    names = [f.get("name") for f in files[:10]]
    return f"Found {len(files)} Drive file(s)", {"count": len(files), "files": names}


def _email_html(subject: str, body: str) -> str:
    """Minimal, readable HTML for automation-sent mail (no heavy branding)."""
    paras = "".join(
        f'<p style="margin:0 0 14px;line-height:1.65">{_html.escape(line)}</p>'
        for line in body.split("\n") if line.strip()
    ) or '<p style="margin:0;line-height:1.65">(no content)</p>'
    return (
        '<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:620px;'
        'margin:0 auto;padding:28px 24px;color:#18181b;font-size:15px">'
        f'<h1 style="font-size:20px;margin:0 0 18px;letter-spacing:-0.01em">{_html.escape(subject)}</h1>'
        f'{paras}</div>'
    )


def _blocked_host(url: str) -> bool:
    try:
        host = (urlparse(url).hostname or "").lower()
    except ValueError:
        return True
    if not host:
        return True
    if host in ("localhost", "::1") or host.startswith(("127.", "0.", "10.", "192.168.", "169.254.")):
        return True
    if host.startswith("172."):
        try:
            second = int(host.split(".")[1])
            return 16 <= second <= 31
        except (IndexError, ValueError):
            return True
    return False


async def _connection(db: AsyncSession, workspace_id: uuid.UUID, provider: str) -> IntegrationConnection | None:
    return (await db.execute(
        select(IntegrationConnection).where(
            IntegrationConnection.workspace_id == workspace_id,
            IntegrationConnection.provider == provider,
        )
    )).scalar_one_or_none()



async def execute_automation(
    db: AsyncSession, automation: Automation, user: User, payload: dict | None = None
) -> tuple[str, list[dict]]:
    """Execute the workflow. Returns (status, log)."""
    nodes: list[dict] = list(automation.nodes or [])
    edges: list[dict] = list(automation.edges or [])
    by_id = {n.get("id"): n for n in nodes if n.get("id")}
    children: dict[str, list[str]] = {}
    has_incoming: set[str] = set()
    for e in edges:
        f, t = e.get("from"), e.get("to")
        if f in by_id and t in by_id:
            children.setdefault(f, []).append(t)
            has_incoming.add(t)

    # Trigger/start nodes: no incoming edge (fall back to trigger-typed nodes).
    starts = [nid for nid in by_id if nid not in has_incoming]
    if not starts:
        starts = [n["id"] for n in nodes if n.get("type") in TRIGGER_TYPES and n.get("id")]

    ctx: dict[str, Any] = {"trigger": payload or {}, "ai": {}, "steps": {}}
    log: list[dict] = []
    now = lambda: datetime.now(timezone.utc).isoformat()  # noqa: E731

    # Start time of the step currently executing, so `add` can record its duration.
    step_started: list[float] = [time.perf_counter()]

    def add(node: dict, status: str, detail: str, output: Any = None) -> None:
        entry = {
            "node": node.get("id"), "type": node.get("type"), "status": status,
            "detail": detail, "at": now(),
            "ms": int((time.perf_counter() - step_started[0]) * 1000),
        }
        if output is not None:
            # Keep the payload in the log so the UI can show per-step data, but
            # cap it so a huge response can't bloat every stored run.
            try:
                blob = _json.dumps(output, default=str)
                entry["data"] = output if len(blob) <= 8000 else {"truncated": blob[:8000]}
            except (TypeError, ValueError):
                entry["data"] = {"repr": str(output)[:2000]}
        log.append(entry)
        if output is not None and node.get("id"):
            ctx["steps"][node["id"]] = output

    async def run_node(node: dict) -> bool:
        """Execute one node. Returns False to cut this branch."""
        step_started[0] = time.perf_counter()
        ntype = node.get("type") or "unknown"
        data = node.get("data") or {}

        if ntype in TRIGGER_TYPES:
            add(node, "ok", "Trigger fired - payload captured", {"payload": ctx["trigger"]})
            return True

        if ntype in AI_TYPES:
            # Metered exactly like other AI features (raises 403 when out of credits).
            from app.api.v1.endpoints.ai import _flush_tokens, _meter
            system = _interp(data.get("systemPrompt", ""), ctx)
            user_prompt = "\n\n".join(filter(None, [
                _interp(data.get("userPrompt", "") or "Process this input", ctx),
                f"Input payload: {ctx['trigger']}" if ctx["trigger"] else "",
            ]))
            try:
                model = await _meter(db, user, automation.workspace_id, "automation")
                # Each provider node really calls THAT provider - picking "Claude"
                # must not quietly run Gemini.
                node_key = decrypt_secret(data.get("apiKey") or "")
                if ntype == "openai":
                    out, label = await _run_openai(system, user_prompt, data.get("model"), node_key)
                elif ntype == "claude":
                    out, label = await _run_claude(system, user_prompt, data.get("model"), node_key)
                else:
                    from app.services.ai.gemini import active_model_label
                    out = await generate_text("\n\n".join(filter(None, [system, user_prompt])), model=model)
                    await _flush_tokens(db)
                    label = active_model_label()
                ctx["ai"] = {"output": out}
                ctx[ntype] = {"output": out}
                add(node, "ok", f"{label} generated {len(out)} chars", {"model": label, "output": out})
            except Exception as exc:  # noqa: BLE001
                add(node, "error", f"AI step failed: {exc}")
                return False
            return True

        # Integration + in-app action nodes - each uses that product's real API,
        # or FlowAI's own Docs / Files / Chat.
        if ntype in ("notion", "sheets", "figma", "drive", "doc", "file", "chat", "voice"):
            try:
                if ntype == "voice":
                    msg, meta = await _run_voice(db, automation, user, data, ctx)
                elif ntype == "notion":
                    msg, meta = await _run_notion(data, ctx)
                elif ntype == "sheets":
                    msg, meta = await _run_sheets(data, ctx)
                elif ntype == "figma":
                    msg, meta = await _run_figma(data, ctx)
                elif ntype == "doc":
                    msg, meta = await _run_doc(db, automation, user, data, ctx)
                elif ntype == "file":
                    msg, meta = await _run_file(db, automation, user, data, ctx)
                elif ntype == "chat":
                    msg, meta = await _run_chat(db, automation, user, data, ctx)
                else:
                    msg, meta = await _run_drive(db, automation.workspace_id, data, ctx)
                ctx[ntype] = meta
                add(node, "ok", msg, meta)
                return True
            except httpx.HTTPStatusError as exc:
                add(node, "error", f"{ntype} API returned HTTP {exc.response.status_code}")
                return False
            except Exception as exc:  # noqa: BLE001
                add(node, "error", f"{ntype} step failed: {exc}")
                return False

        if ntype == "filter":
            field = data.get("field", "")
            op = data.get("op", "equals")
            expected = _interp(str(data.get("value", "")), ctx).lower()
            actual = _lookup(ctx, field)
            if actual is None:
                actual = _lookup(ctx, f"trigger.{field}") or _lookup(ctx, f"ai.{field}")
            actual_s = ("" if actual is None else str(actual)).lower()
            passed = (
                actual_s == expected if op == "equals"
                else actual_s != expected if op == "not_equals"
                else expected in actual_s
            )
            if passed:
                add(node, "ok", f"Filter passed: {field} {op} “{expected}”")
                return True
            stop = (data.get("noMatch") or "continue") == "stop"
            add(node, "ok" if not stop else "skipped",
                f"Filter did not match ({field}={actual_s!r} vs “{expected}”)" + (" - branch stopped" if stop else " - continuing"))
            return not stop

        if ntype == "task":
            name = _interp(data.get("name") or node.get("sub") or "", ctx).strip() or f"Task from “{automation.name}”"
            task = await TaskRepository(db).create(
                workspace_id=automation.workspace_id, reporter_id=user.id,
                name=name[:300], status="todo", priority=data.get("priority") or "Medium",
                description=_interp(data.get("description", ""), ctx) or None,
            )
            await ActivityRepository(db).record(
                workspace_id=automation.workspace_id, actor_id=user.id, verb="created_task",
                object_type="task", object_id=task.id,
                summary=f"automation “{automation.name}” created task “{task.name}”",
                meta={"by_ai": True},
            )
            add(node, "ok", f"Created task “{task.name}”", {"task_id": str(task.id), "name": task.name})
            return True

        if ntype == "email":
            recipient_id = automation.created_by or user.id
            recipient = await UserRepository(db).get_by_id(recipient_id)
            title = _interp(data.get("subject", ""), ctx).strip() or f"Automation “{automation.name}” ran"
            body = _interp(data.get("body", ""), ctx).strip() or (str(ctx["ai"].get("output", ""))[:2000] or "")

            # "to" may be a literal address, a {{...}} expression, or blank (owner).
            to_raw = _interp(str(data.get("to", "")), ctx).strip()
            targets = [t.strip() for t in to_raw.replace(";", ",").split(",") if t.strip()]
            if not targets:
                owner_email = getattr(recipient, "email", None)
                targets = [owner_email] if owner_email else []

            # Always record it in-app so there's a trail even if delivery is off.
            await notify(
                db, workspace_id=automation.workspace_id, recipient=recipient, recipient_id=recipient_id,
                actor_id=user.id, type="system", title=title[:200], body=body[:500] or None,
            )

            if not targets:
                add(node, "error", "No recipient - set a “To” address on this step")
                return False

            html = _email_html(title, body)
            sent, failed = [], []
            for addr in targets[:20]:
                try:
                    await asyncio.to_thread(send_raw_email, to=addr, subject=title[:200], html=html)
                    sent.append(addr)
                except Exception as exc:  # noqa: BLE001
                    failed.append(f"{addr} ({exc})")

            if sent and not failed:
                add(node, "ok", f"Emailed {', '.join(sent)}", {"to": sent, "subject": title})
                return True
            if sent:
                add(node, "ok", f"Emailed {', '.join(sent)}; failed: {', '.join(failed)}", {"to": sent, "failed": failed})
                return True
            add(node, "error", f"Email delivery failed: {', '.join(failed)}")
            return False

        if ntype == "slack":
            conn = await _connection(db, automation.workspace_id, "slack")
            if conn is None:
                add(node, "error", "Slack is not connected - connect it on the Integrations page")
                return False
            msg = _interp(data.get("message", ""), ctx).strip() or f"FlowAI automation “{automation.name}” ran."
            try:
                if conn.token.startswith(("http://", "https://")):
                    async with httpx.AsyncClient(timeout=10) as client:
                        resp = await client.post(conn.token, json={"text": msg})
                    if resp.status_code >= 400:
                        add(node, "error", f"Slack webhook returned {resp.status_code}")
                        return False
                    add(node, "ok", "Posted to Slack (webhook)")
                else:
                    channel = _interp(data.get("channel", ""), ctx).strip()
                    if not channel:
                        add(node, "error", "Slack step needs a channel (set it in the node's configuration)")
                        return False
                    await slack_post(conn.token, channel, msg)
                    add(node, "ok", f"Posted to Slack {channel}")
            except (httpx.HTTPError, IntegrationError) as exc:
                add(node, "error", f"Slack post failed: {getattr(exc, 'message', exc)}")
                return False
            return True

        if ntype == "discord":
            conn = await _connection(db, automation.workspace_id, "discord")
            url = conn.token if conn and conn.token.startswith(("http://", "https://")) else _interp(data.get("webhookUrl", ""), ctx).strip()
            if not url:
                add(node, "error", "Discord is not connected - connect a webhook on the Integrations page")
                return False
            msg = _interp(data.get("message", ""), ctx).strip() or f"FlowAI automation “{automation.name}” ran."
            try:
                async with httpx.AsyncClient(timeout=10) as client:
                    resp = await client.post(url, json={"content": msg})
                if resp.status_code >= 400:
                    add(node, "error", f"Discord webhook returned {resp.status_code}")
                    return False
                add(node, "ok", "Posted to Discord")
            except httpx.HTTPError as exc:
                add(node, "error", f"Discord webhook failed: {exc}")
                return False
            return True

        if ntype == "zapier":
            url = _interp(data.get("url", ""), ctx).strip()
            if not url.startswith("https://hooks.zapier.com/"):
                add(node, "error", "Zapier step needs a hooks.zapier.com catch-hook URL")
                return False
            try:
                async with httpx.AsyncClient(timeout=10) as client:
                    resp = await client.post(url, json={"trigger": ctx["trigger"], "ai": ctx["ai"], "automation": automation.name})
                if resp.status_code >= 400:
                    add(node, "error", f"Zapier hook returned {resp.status_code}")
                    return False
                add(node, "ok", "Sent to Zapier")
            except httpx.HTTPError as exc:
                add(node, "error", f"Zapier hook failed: {exc}")
                return False
            return True

        if ntype == "github":
            repo_name = _interp(data.get("repo", ""), ctx).strip()
            if not repo_name or "/" not in repo_name:
                add(node, "error", "GitHub step needs a repository as owner/name")
                return False
            account = await UserRepository(db).get_oauth_account_by_user(
                automation.created_by or user.id, "github"
            )
            if account is None or not account.access_token:
                add(node, "error", "GitHub is not connected - connect it on the Integrations page")
                return False
            title = _interp(data.get("title", ""), ctx).strip() or f"Automation: {automation.name}"
            body_text = _interp(data.get("body", ""), ctx).strip() or str(ctx["ai"].get("output", ""))[:2000]
            try:
                issue = await GitHubClient(account.access_token).create_issue(repo_name, title[:250], body_text)
                add(node, "ok", f"Created GitHub issue #{issue.get('number')} in {repo_name}", issue)
            except GitHubError as exc:
                add(node, "error", f"GitHub issue failed: {exc.message}")
                return False
            return True

        if ntype == "linear":
            conn = await _connection(db, automation.workspace_id, "linear")
            if conn is None:
                add(node, "error", "Linear is not connected - connect it on the Integrations page")
                return False
            title = _interp(data.get("title", ""), ctx).strip() or f"Automation: {automation.name}"
            desc = _interp(data.get("description", ""), ctx).strip() or str(ctx["ai"].get("output", ""))[:2000]
            try:
                issue = await linear_create_issue(conn.token, conn.extra, title[:250], desc)
                add(node, "ok", f"Created Linear issue {issue.get('id')}", issue)
            except IntegrationError as exc:
                add(node, "error", f"Linear issue failed: {exc.message}")
                return False
            return True

        if ntype == "http":
            url = _interp(data.get("url", ""), ctx).strip()
            if not url.startswith(("http://", "https://")) or _blocked_host(url):
                add(node, "error", "HTTP step needs a public http(s) URL")
                return False
            method = (data.get("method") or "POST").upper()
            try:
                async with httpx.AsyncClient(timeout=10) as client:
                    resp = await client.request(method, url, json=ctx["trigger"] if method != "GET" else None)
                add(node, "ok", f"{method} {url} → {resp.status_code}", {"status_code": resp.status_code})
            except httpx.HTTPError as exc:
                add(node, "error", f"HTTP request failed: {exc}")
                return False
            return True

        add(node, "skipped", f"“{ntype}” actions aren’t supported yet")
        return True

    # BFS from the start nodes; a cut branch stops enqueueing its children.
    visited: set[str] = set()
    queue: deque[str] = deque(nid for nid in starts if nid)
    while queue:
        nid = queue.popleft()
        if nid in visited:
            continue
        visited.add(nid)
        node = by_id.get(nid)
        if node is None:
            continue
        proceed = await run_node(node)
        if proceed:
            for child in children.get(nid, []):
                if child not in visited:
                    queue.append(child)

    status = "error" if any(s["status"] == "error" for s in log) else "success"
    return status, log
