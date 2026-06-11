from __future__ import annotations

import hashlib
import json
import logging
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.chat import Channel, Message
from app.models.content import Decision, Document, DocumentComment
from app.models.meeting import Meeting
from app.models.task import Task

logger = logging.getLogger("flowai.decisions")

# Scans the workspace's real activity and extracts the decisions people actually
# made - "let's use PostgreSQL over MongoDB" in chat becomes a logged decision
# with the losing option recorded as an alternative.

LOOKBACK_DAYS = 30
MAX_CHARS_PER_SOURCE = 12_000

CATEGORIES = [
    "Backend", "Frontend", "Design", "API", "Scope", "Infra",
    "Product", "AI", "Engineering", "Security", "Process", "Other",
]

PROMPT = """You extract DECISIONS a software team has actually made, from their real work activity.

A decision is a concrete choice the team committed to. Examples:
- "let's use PostgreSQL over MongoDB" → a decision, alternative = MongoDB
- "we'll ship the beta on the 30th instead of the 15th" → a decision
- "agreed, drop the Jira integration for v1" → a decision (scope)
- "switching auth to Clerk" → a decision

NOT decisions (never return these):
- Questions or musings: "should we use Postgres?", "maybe we try Redis"
- Task assignments or status updates: "I'll fix the bug", "deployed to staging"
- Opinions with no commitment: "I like Postgres better"
- Greetings, jokes, general chatter

Return ONLY a JSON object:
{"decisions": [{
  "title": string (<= 90 chars, imperative and specific, e.g. "Use PostgreSQL over MongoDB"),
  "summary": string (one sentence explaining what was decided),
  "rationale": string (why, if stated; else ""),
  "alternatives": [string] (options explicitly rejected or compared against; [] if none),
  "category": one of %s,
  "confidence": number 0.0-1.0 (how certain this is a real, committed decision),
  "excerpt": string (the VERBATIM sentence from the source that proves it, <= 200 chars),
  "source_ref": string (the exact "ref" value of the item it came from)
}]}

Rules:
- Only include items with confidence >= 0.55. If nothing qualifies, return {"decisions": []}.
- Never invent content. `excerpt` MUST be copied verbatim from the input.
- `source_ref` MUST be one of the refs given in the input.
- Merge duplicates: if the same decision appears twice, return it once with the clearest excerpt.
""" % (CATEGORIES,)


@dataclass
class SourceItem:
    """One scannable piece of activity."""
    ref: str                 # stable id used to map results back
    kind: str                # chat | meeting | task | doc
    name: str                # human label ("#general", "Sprint planning")
    origin_id: str           # uuid of the origin record
    text: str
    author_id: uuid.UUID | None = None


@dataclass
class ScanResult:
    created: list[Decision] = field(default_factory=list)
    scanned: dict[str, int] = field(default_factory=dict)
    skipped_duplicates: int = 0
    ai: bool = True
    note: str | None = None


def _since() -> datetime:
    return datetime.now(timezone.utc) - timedelta(days=LOOKBACK_DAYS)


def dedupe_key(kind: str, origin_id: str, title: str) -> str:
    """Stable across re-scans: same origin + same decision → same key."""
    norm = " ".join(title.lower().split())
    return hashlib.sha1(f"{kind}:{origin_id}:{norm}".encode()).hexdigest()[:40]


# ── Collectors: turn each source into scannable text ─────────────────────────

async def _collect_chat(db: AsyncSession, ws: uuid.UUID) -> list[SourceItem]:
    rows = await db.execute(
        select(Message, Channel)
        .join(Channel, Message.channel_id == Channel.id)
        .where(Channel.workspace_id == ws, Message.created_at >= _since())
        .order_by(Message.created_at.asc())
        .limit(400)
    )
    # Group consecutive messages per channel so the model sees conversation flow.
    per_channel: dict[str, list[tuple[Message, Channel]]] = {}
    for msg, ch in rows.all():
        if not (msg.content or "").strip():
            continue
        per_channel.setdefault(str(ch.id), []).append((msg, ch))

    items: list[SourceItem] = []
    for cid, pairs in per_channel.items():
        ch = pairs[0][1]
        body = "\n".join(f"- {m.content.strip()}" for m, _ in pairs)[:MAX_CHARS_PER_SOURCE]
        items.append(SourceItem(
            ref=f"chat:{cid}", kind="chat", name=f"#{ch.name}", origin_id=cid, text=body,
            author_id=pairs[-1][0].sender_id,
        ))
    return items


async def _collect_meetings(db: AsyncSession, ws: uuid.UUID) -> list[SourceItem]:
    rows = await db.execute(
        select(Meeting).where(Meeting.workspace_id == ws, Meeting.created_at >= _since()).limit(40)
    )
    items = []
    for m in rows.scalars().all():
        text = "\n".join(filter(None, [m.summary, m.transcript]))[:MAX_CHARS_PER_SOURCE]
        if text.strip():
            items.append(SourceItem(ref=f"meeting:{m.id}", kind="meeting", name=m.title,
                                    origin_id=str(m.id), text=text))
    return items


async def _collect_tasks(db: AsyncSession, ws: uuid.UUID) -> list[SourceItem]:
    rows = await db.execute(
        select(Task).where(Task.workspace_id == ws, Task.created_at >= _since()).limit(150)
    )
    items = []
    for t in rows.scalars().all():
        parts = [t.name, t.description or ""]
        # Task comments live as JSONB on the task itself.
        for c in (t.comments or []):
            if isinstance(c, dict):
                body = str(c.get("body") or c.get("text") or "").strip()
                if body:
                    parts.append(f"comment: {body}")
        text = "\n".join(p for p in parts if p.strip())[:MAX_CHARS_PER_SOURCE]
        if len(text.strip()) > 25:
            items.append(SourceItem(ref=f"task:{t.id}", kind="task", name=t.name,
                                    origin_id=str(t.id), text=text))
    return items


def _doc_text(content: Any) -> str:
    blocks = (content or {}).get("blocks") if isinstance(content, dict) else None
    if not isinstance(blocks, list):
        return ""
    return "\n".join(str(b.get("text") or "") for b in blocks if isinstance(b, dict))


async def _collect_docs(db: AsyncSession, ws: uuid.UUID) -> list[SourceItem]:
    rows = await db.execute(
        select(Document).where(Document.workspace_id == ws, Document.updated_at >= _since()).limit(60)
    )
    docs = list(rows.scalars().all())
    items = []
    for d in docs:
        parts = [d.title, _doc_text(d.content)]
        crows = await db.execute(
            select(DocumentComment).where(DocumentComment.document_id == d.id).limit(50)
        )
        for c in crows.scalars().all():
            if (c.body or "").strip():
                parts.append(f"comment: {c.body.strip()}")
        text = "\n".join(p for p in parts if p and p.strip())[:MAX_CHARS_PER_SOURCE]
        if len(text.strip()) > 25:
            items.append(SourceItem(ref=f"doc:{d.id}", kind="doc", name=d.title,
                                    origin_id=str(d.id), text=text))
    return items


COLLECTORS = {
    "chat": _collect_chat,
    "meeting": _collect_meetings,
    "task": _collect_tasks,
    "doc": _collect_docs,
}


# ── The engine ───────────────────────────────────────────────────────────────

async def scan_workspace(
    db: AsyncSession, workspace_id: uuid.UUID, user_id: uuid.UUID | None,
    sources: list[str] | None = None, model: str | None = None,
) -> ScanResult:
    """Collect activity, ask the model for decisions, and persist the new ones."""
    from app.services.ai.gemini import ai_enabled, generate_json

    wanted = sources or list(COLLECTORS)
    result = ScanResult()

    items: list[SourceItem] = []
    for kind in wanted:
        collector = COLLECTORS.get(kind)
        if not collector:
            continue
        found = await collector(db, workspace_id)
        result.scanned[kind] = len(found)
        items.extend(found)

    if not items:
        result.note = "No recent activity to scan."
        return result
    if not ai_enabled():
        result.ai = False
        result.note = "AI is not configured - set GEMINI_API_KEY to extract decisions."
        return result

    payload = [{"ref": i.ref, "where": f"{i.kind} · {i.name}", "content": i.text} for i in items]
    prompt = f"{PROMPT}\n\nACTIVITY:\n{json.dumps(payload, ensure_ascii=False)[:60_000]}\n\nRespond with ONLY the JSON."

    try:
        data = await generate_json(prompt, model=model)
    except Exception as exc:  # noqa: BLE001
        logger.warning("decision extraction failed: %s", exc)
        result.ai = False
        result.note = f"Extraction failed: {exc}"
        return result

    by_ref = {i.ref: i for i in items}
    raw = data.get("decisions") if isinstance(data, dict) else None
    if not isinstance(raw, list):
        result.note = "The model returned no decisions."
        return result

    # Existing keys so a re-scan is idempotent.
    existing = await db.execute(
        select(Decision.dedupe_key).where(Decision.workspace_id == workspace_id)
    )
    seen: set[str] = {k for k in existing.scalars().all() if k}

    for row in raw[:40]:
        if not isinstance(row, dict):
            continue
        title = str(row.get("title") or "").strip()[:300]
        if not title:
            continue
        try:
            confidence = float(row.get("confidence", 0))
        except (TypeError, ValueError):
            confidence = 0.0
        if confidence < 0.55:
            continue

        src = by_ref.get(str(row.get("source_ref") or ""))
        kind = src.kind if src else "manual"
        origin = src.origin_id if src else ""
        key = dedupe_key(kind, origin, title)
        if key in seen:
            result.skipped_duplicates += 1
            continue
        seen.add(key)

        category = str(row.get("category") or "Other")
        if category not in CATEGORIES:
            category = "Other"
        alts = [str(a)[:120] for a in (row.get("alternatives") or []) if isinstance(a, (str, int, float))][:6]

        decision = Decision(
            workspace_id=workspace_id,
            author_id=user_id,
            decided_by=src.author_id if src else None,
            title=title,
            summary=str(row.get("summary") or "")[:2000] or None,
            rationale=str(row.get("rationale") or "")[:2000] or None,
            excerpt=str(row.get("excerpt") or "")[:600] or None,
            alternatives=alts,
            category=category,
            # Anything the model is unsure about waits for a human.
            status="proposed" if confidence >= 0.75 else "needs-review",
            confidence=round(confidence, 2),
            dedupe_key=key,
            source={
                "kind": kind,
                "name": src.name if src else "AI scan",
                "id": origin,
                "by_ai": True,
            },
        )
        db.add(decision)
        result.created.append(decision)

    if result.created:
        await db.flush()
        for d in result.created:
            await db.refresh(d)
    return result
