from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Query

from pydantic import BaseModel

from app.api.v1.guards import ensure_member
from app.core.config import settings
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.user import User
from app.repositories.content import DecisionRepository
from app.repositories.meeting import MeetingRepository
from app.schemas.meeting import MeetingCreate, MeetingFinalize, MeetingResponse, TranscriptUpload
from app.services import livekit
from app.services.ai.gemini import ai_enabled, generate_json
from app.services.audit import record_audit

router = APIRouter(tags=["meetings"])


@router.get("", response_model=list[MeetingResponse])
async def list_meetings(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[MeetingResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    items = await MeetingRepository(db).list(workspace_id)
    return [MeetingResponse.model_validate(m) for m in items]


@router.post("", response_model=MeetingResponse, status_code=201)
async def create_meeting(
    body: MeetingCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> MeetingResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    repo = MeetingRepository(db)
    # A unique room name powering the LiveKit video call.
    room_name = f"flowai-{secrets.token_urlsafe(9).replace('_', '').replace('-', '')}"
    meeting = await repo.create(
        workspace_id=workspace_id, created_by=user.id, room_name=room_name, **body.model_dump()
    )
    return MeetingResponse.model_validate(meeting)


# ── Live video (LiveKit) ─────────────────────────────────────────────────────

class TokenResponse(BaseModel):
    url: str
    token: str
    room: str


class TranscriptAppend(BaseModel):
    speaker: str = "Speaker"
    text: str


@router.get("/{meeting_id}/token", response_model=TokenResponse)
async def meeting_token(meeting_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> TokenResponse:
    """Mint a LiveKit access token for this meeting's room."""
    user: User = current_user  # type: ignore[assignment]
    repo = MeetingRepository(db)
    meeting = await repo.get(meeting_id)
    if meeting is None:
        raise NotFoundError("Meeting")
    await ensure_member(db, meeting.workspace_id, user)
    if not livekit.configured():
        raise AppError("Live video is not configured. Set LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET in the backend .env.", 503)
    room = meeting.room_name or f"flowai-{str(meeting.id).replace('-', '')[:16]}"
    if meeting.status == "upcoming":
        await repo.update(meeting, {"status": "live"})
    token = livekit.access_token(room=room, identity=str(user.id), name=user.name or user.email or "Guest")
    return TokenResponse(url=settings.livekit_url, token=token, room=room)


@router.post("/{meeting_id}/transcript-append", response_model=MeetingResponse)
async def transcript_append(
    meeting_id: uuid.UUID, body: TranscriptAppend, current_user: CurrentUser, db: DbDep
) -> MeetingResponse:
    """Append a live speech-to-text line to the meeting transcript (persisted)."""
    user: User = current_user  # type: ignore[assignment]
    repo = MeetingRepository(db)
    meeting = await repo.get(meeting_id)
    if meeting is None:
        raise NotFoundError("Meeting")
    await ensure_member(db, meeting.workspace_id, user)
    line = f"{body.speaker}: {body.text.strip()}"
    existing = (meeting.transcript or "").rstrip()
    meeting = await repo.update(meeting, {"transcript": (existing + "\n" + line) if existing else line})
    return MeetingResponse.model_validate(meeting)


async def _summarize_and_store(db, repo, meeting, transcript, user, duration_seconds):
    """Run AI (or deterministic fallback) over the transcript, persist the summary,
    action items and decisions, mark the meeting completed, and push decisions into
    the Decisions module."""
    summary, action_items, decisions = _summarize_fallback(transcript)
    if ai_enabled():
        try:
            from app.repositories.workspace import WorkspaceRepository
            from app.services.ai.gemini import resolve_model
            ws = await WorkspaceRepository(db).get_by_id(meeting.workspace_id)
            model = resolve_model(ws.settings if ws is not None else None)
            prompt = (
                "You are an expert meeting analyst. Given the transcript, respond with ONLY a JSON "
                'object with keys: "summary" (3-5 sentences), "action_items" (array of objects with '
                'task, assignee, priority), and "decisions" (array of objects with title, category, '
                f'rationale).\n\nTranscript:\n{transcript}'
            )
            data = await generate_json(prompt, model=model)
            summary = data.get("summary") or summary
            action_items = data.get("action_items") or action_items
            decisions = data.get("decisions") or decisions
        except Exception:
            pass

    meeting = await repo.update(meeting, {
        "transcript": transcript,
        "summary": summary,
        "action_items": action_items,
        "decisions": decisions,
        "status": "completed",
        "duration_seconds": duration_seconds or meeting.duration_seconds,
    })

    dec_repo = DecisionRepository(db)
    for d in decisions:
        if not isinstance(d, dict) or not d.get("title"):
            continue
        await dec_repo.create(
            workspace_id=meeting.workspace_id, author_id=user.id,
            title=str(d["title"])[:300], category=str(d.get("category") or "Other")[:40],
            rationale=d.get("rationale"), status="accepted",
            source={"meeting_id": str(meeting.id), "meeting_title": meeting.title},
        )
    await record_audit(
        db, workspace_id=meeting.workspace_id, actor=user, verb="summarized_meeting",
        summary=f"AI summarized “{meeting.title}” - {len(decisions)} decision(s), {len(action_items)} action item(s)",
        object_type="meeting", object_id=meeting.id,
    )
    return meeting


@router.post("/{meeting_id}/end", response_model=MeetingResponse)
async def end_meeting(meeting_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> MeetingResponse:
    """End a meeting and AUTO-generate the summary from the live transcript that
    was captured during the call (no manual transcript entry)."""
    user: User = current_user  # type: ignore[assignment]
    repo = MeetingRepository(db)
    meeting = await repo.get(meeting_id)
    if meeting is None:
        raise NotFoundError("Meeting")
    await ensure_member(db, meeting.workspace_id, user)
    transcript = (meeting.transcript or "").strip()
    if not transcript:
        # Nothing was captured - mark completed without a summary.
        meeting = await repo.update(meeting, {"status": "completed"})
        return MeetingResponse.model_validate(meeting)
    meeting = await _summarize_and_store(db, repo, meeting, transcript, user, meeting.duration_seconds)
    return MeetingResponse.model_validate(meeting)


@router.post("/{meeting_id}/finalize", response_model=MeetingResponse)
async def finalize_meeting(
    meeting_id: uuid.UUID, body: MeetingFinalize, current_user: CurrentUser, db: DbDep
) -> MeetingResponse:
    """Manually finalize with a pasted transcript (fallback to the auto /end flow)."""
    user: User = current_user  # type: ignore[assignment]
    repo = MeetingRepository(db)
    meeting = await repo.get(meeting_id)
    if meeting is None:
        raise NotFoundError("Meeting")
    await ensure_member(db, meeting.workspace_id, user)
    meeting = await _summarize_and_store(db, repo, meeting, body.transcript, user, body.duration_seconds)
    return MeetingResponse.model_validate(meeting)


def _summarize_fallback(transcript: str) -> tuple[str, list, list]:
    """Deterministic extraction used when AI is unavailable. Pulls decisions from
    lines mentioning a decision and action items from "will/owns/action" lines."""
    raw = [ln.strip() for ln in transcript.replace(". ", ".\n").splitlines() if ln.strip()]
    summary = " ".join(raw[:3]) if raw else "Meeting transcript received."
    decisions: list = []
    actions: list = []
    for ln in raw:
        low = ln.lower()
        text = ln.split(":", 1)[1].strip() if ":" in ln and len(ln.split(":", 1)[0]) < 20 else ln
        if "decision" in low or "we agreed" in low or "agreed to" in low:
            decisions.append({"title": text[:200], "category": "Other", "rationale": None})
        elif " will " in f" {low} " or "i'll " in low or " owns " in low or low.startswith("action"):
            actions.append({"task": text[:200], "assignee": "", "priority": "Medium"})
    return summary, actions[:8], decisions[:8]


@router.get("/{meeting_id}", response_model=MeetingResponse)
async def get_meeting(meeting_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> MeetingResponse:
    user: User = current_user  # type: ignore[assignment]
    meeting = await MeetingRepository(db).get(meeting_id)
    if meeting is None:
        raise NotFoundError("Meeting")
    await ensure_member(db, meeting.workspace_id, user)
    return MeetingResponse.model_validate(meeting)


@router.post("/{meeting_id}/transcript", response_model=MeetingResponse)
async def upload_transcript(
    meeting_id: uuid.UUID, body: TranscriptUpload, current_user: CurrentUser, db: DbDep
) -> MeetingResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = MeetingRepository(db)
    meeting = await repo.get(meeting_id)
    if meeting is None:
        raise NotFoundError("Meeting")
    await ensure_member(db, meeting.workspace_id, user)
    meeting = await repo.update(meeting, {"transcript": body.transcript})
    return MeetingResponse.model_validate(meeting)


@router.delete("/{meeting_id}", status_code=204)
async def delete_meeting(meeting_id: uuid.UUID, current_user: CurrentUser, db: DbDep) -> None:
    user: User = current_user  # type: ignore[assignment]
    repo = MeetingRepository(db)
    meeting = await repo.get(meeting_id)
    if meeting is None:
        raise NotFoundError("Meeting")
    await ensure_member(db, meeting.workspace_id, user)
    await repo.delete(meeting)
