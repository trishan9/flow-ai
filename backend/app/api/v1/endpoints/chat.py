from __future__ import annotations

import re
import uuid

from fastapi import APIRouter, Query

from app.api.v1.guards import ensure_member
from app.api.ws.chat import manager as ws_manager
from app.core.dependencies import CurrentUser, DbDep
from app.core.exceptions import AppError, NotFoundError
from app.models.user import User
from app.repositories.chat import ChatRepository
from app.repositories.user import UserRepository
from app.repositories.workspace import WorkspaceRepository
from app.services.notify import notify
from app.schemas.chat import (
    AiReplyRequest,
    ChannelCreate,
    ChannelResponse,
    DMCreate,
    MessageCreate,
    MessageResponse,
    ReactionRequest,
)

router = APIRouter(tags=["chat"])


async def _dm_name(db, channel, me_id) -> tuple[str | None, str | None]:
    """For a DM channel, resolve the *other* participant's id + name."""
    if channel.kind != "dm":
        return None, None
    others = [m for m in (channel.dm_members or []) if m != str(me_id)]
    other_id = others[0] if others else None
    if not other_id:
        return None, None
    other = await db.get(User, uuid.UUID(other_id))
    return other_id, (getattr(other, "name", None) or getattr(other, "email", None) or "Direct message") if other else None


def _ensure_channel_access(channel, user) -> None:
    """DM channels are only accessible to their two participants."""
    if channel.kind == "dm" and str(user.id) not in (channel.dm_members or []):
        raise NotFoundError("Channel")


@router.get("/channels", response_model=list[ChannelResponse])
async def list_channels(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[ChannelResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    channels = await ChatRepository(db).list_channels(workspace_id)
    return [ChannelResponse.model_validate(c) for c in channels]


@router.post("/channels", response_model=ChannelResponse, status_code=201)
async def create_channel(
    body: ChannelCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> ChannelResponse:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    channel = await ChatRepository(db).create_channel(
        workspace_id=workspace_id, created_by=user.id, **body.model_dump()
    )
    return ChannelResponse.model_validate(channel)


@router.get("/dms", response_model=list[ChannelResponse])
async def list_dms(
    current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> list[ChannelResponse]:
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    dms = await ChatRepository(db).list_dms(workspace_id, user.id)
    out: list[ChannelResponse] = []
    for c in dms:
        oid, oname = await _dm_name(db, c, user.id)
        resp = ChannelResponse.model_validate(c)
        resp.dm_user_id, resp.dm_name = oid, oname
        out.append(resp)
    return out


@router.post("/dm", response_model=ChannelResponse, status_code=201)
async def open_dm(
    body: DMCreate, current_user: CurrentUser, db: DbDep, workspace_id: uuid.UUID = Query(...)
) -> ChannelResponse:
    """Get or create the direct-message channel between the current user and
    another workspace member."""
    user: User = current_user  # type: ignore[assignment]
    await ensure_member(db, workspace_id, user)
    if body.user_id == user.id:
        raise AppError("You cannot DM yourself.", 422)
    await ensure_member(db, workspace_id, type("U", (), {"id": body.user_id})())  # both must be members
    channel = await ChatRepository(db).get_or_create_dm(workspace_id, user.id, body.user_id)
    oid, oname = await _dm_name(db, channel, user.id)
    resp = ChannelResponse.model_validate(channel)
    resp.dm_user_id, resp.dm_name = oid, oname
    return resp


@router.get("/channels/{channel_id}/messages", response_model=list[MessageResponse])
async def list_messages(
    channel_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbDep,
    before: uuid.UUID | None = None,
    limit: int = Query(50, le=100),
) -> list[MessageResponse]:
    user: User = current_user  # type: ignore[assignment]
    repo = ChatRepository(db)
    channel = await repo.get_channel(channel_id)
    if channel is None:
        raise NotFoundError("Channel")
    await ensure_member(db, channel.workspace_id, user)
    _ensure_channel_access(channel, user)
    messages = await repo.list_messages(channel_id, limit=limit, before=before)
    counts = await repo.reply_counts([m.id for m in messages])
    out = []
    for m in messages:
        resp = MessageResponse.model_validate(m)
        resp.reply_count = counts.get(m.id, 0)
        out.append(resp)
    return out


@router.get("/channels/{channel_id}/messages/{message_id}/replies", response_model=list[MessageResponse])
async def list_replies(
    channel_id: uuid.UUID, message_id: uuid.UUID, current_user: CurrentUser, db: DbDep
) -> list[MessageResponse]:
    user: User = current_user  # type: ignore[assignment]
    repo = ChatRepository(db)
    channel = await repo.get_channel(channel_id)
    if channel is None:
        raise NotFoundError("Channel")
    await ensure_member(db, channel.workspace_id, user)
    _ensure_channel_access(channel, user)
    replies = await repo.list_replies(message_id)
    return [MessageResponse.model_validate(r) for r in replies]


@router.post("/channels/{channel_id}/messages", response_model=MessageResponse, status_code=201)
async def send_message(
    channel_id: uuid.UUID, body: MessageCreate, current_user: CurrentUser, db: DbDep
) -> MessageResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = ChatRepository(db)
    channel = await repo.get_channel(channel_id)
    if channel is None:
        raise NotFoundError("Channel")
    await ensure_member(db, channel.workspace_id, user)
    _ensure_channel_access(channel, user)
    content = (body.content or "").strip()
    attachments = [a.model_dump() for a in body.attachments]
    if not content and not attachments:
        raise AppError("Message cannot be empty.", 422)
    message = await repo.create_message(
        channel_id=channel_id,
        sender_id=user.id,
        content=content,
        thread_parent_id=body.thread_parent_id,
        reactions={},
        attachments=attachments,
    )

    # Notify @mentioned members (by first name or email local-part) and members
    # of any @Role that was mentioned. Handles allow spaces inside role names
    # via the "@Role Name" form the composer inserts, matched case-insensitively.
    handles = {h.lower() for h in re.findall(r"@([A-Za-z0-9_]+)", body.content)}
    raw_lower = (body.content or "").lower()
    if handles:
        members = await WorkspaceRepository(db).get_members(channel.workspace_id)
        actor = getattr(user, "name", None) or "Someone"
        notified: set = set()

        # Which roles were mentioned → collect their members.
        role_member_ids: set = set()
        role_hit = False
        from app.models.role import MemberRole, Role
        from sqlalchemy import select as _select

        roles = (await db.execute(
            _select(Role).where(Role.workspace_id == channel.workspace_id)
        )).scalars().all()
        for role in roles:
            token = role.name.lower()
            if f"@{token}" in raw_lower or token.replace(" ", "") in handles:
                role_hit = True
                rows = (await db.execute(
                    _select(MemberRole.user_id).where(
                        MemberRole.workspace_id == channel.workspace_id, MemberRole.role_id == role.id
                    )
                )).scalars().all()
                role_member_ids.update(rows)

        for m in members:
            if m.user_id == user.id or m.user_id in notified or m.user is None:
                continue
            first = (m.user.name or "").split(" ")[0].lower()
            local = (m.user.email or "").split("@")[0].lower()
            by_role = m.user_id in role_member_ids
            if first in handles or local in handles or by_role:
                notified.add(m.user_id)
                await notify(
                    db,
                    workspace_id=channel.workspace_id,
                    recipient=m.user,
                    recipient_id=m.user_id,
                    actor_id=user.id,
                    type="mention",
                    title=f"{actor} mentioned {'your role' if by_role and first not in handles and local not in handles else 'you'} in #{channel.name}",
                    body=content[:200],
                )
    # Notify the other participant of a direct message (gated by their prefs).
    if channel.kind == "dm" and not body.thread_parent_id:
        actor = getattr(user, "name", None) or "Someone"
        for other_id in (channel.dm_members or []):
            if str(other_id) == str(user.id):
                continue
            try:
                recipient_uuid = uuid.UUID(str(other_id))
            except (ValueError, TypeError):
                continue
            recipient = await UserRepository(db).get_by_id(recipient_uuid)
            await notify(
                db, workspace_id=channel.workspace_id, recipient=recipient, recipient_id=recipient_uuid,
                actor_id=user.id, type="dm", title=f"{actor} sent you a message",
                body=(content or "Sent an attachment")[:200],
            )

    resp = MessageResponse.model_validate(message)
    # Broadcast to everyone connected to this channel (live for senders too).
    if body.thread_parent_id:
        await ws_manager.broadcast(str(channel_id), {
            "type": "thread.reply", "parent_id": str(body.thread_parent_id),
            "message": resp.model_dump(mode="json"),
        })
    else:
        await ws_manager.broadcast(str(channel_id), {"type": "message.new", "message": resp.model_dump(mode="json")})
    return resp


@router.post("/channels/{channel_id}/ai-reply", response_model=MessageResponse, status_code=201)
async def ai_reply(
    channel_id: uuid.UUID, body: AiReplyRequest, current_user: CurrentUser, db: DbDep
) -> MessageResponse:
    """Answer an @FlowAI mention in-channel. The reply is a real, persisted
    message authored by FlowAI (sender_id NULL, is_ai true) and broadcast over
    the channel socket so everyone sees it, not just the asker."""
    from app.services.ai.gemini import generate_text
    from app.services.limits import ensure_credits
    from app.repositories.usage import UsageRepository

    user: User = current_user  # type: ignore[assignment]
    repo = ChatRepository(db)
    channel = await repo.get_channel(channel_id)
    if channel is None:
        raise NotFoundError("Channel")
    await ensure_member(db, channel.workspace_id, user)
    _ensure_channel_access(channel, user)

    ws = await WorkspaceRepository(db).get_by_id(channel.workspace_id)
    if ws is not None:
        await ensure_credits(db, ws, cost=1)  # 403s when the plan's credits are spent

    # Recent channel history gives the assistant conversational context.
    history = await repo.list_messages(channel_id, limit=12)
    convo = "\n".join(
        f"{'FlowAI' if m.is_ai else 'User'}: {re.sub(r'<[^>]+>', '', m.content or '').strip()}"
        for m in reversed(history) if (m.content or "").strip()
    )
    prompt = (
        "You are FlowAI, a helpful assistant inside a team chat channel. Answer the "
        "user's message concisely and conversationally (2-5 sentences unless asked for "
        "more). Plain text only - no markdown headings.\n\n"
        f"Recent conversation:\n{convo}\n\nThe user asked you: {body.prompt}\n\nYour reply:"
    )
    try:
        answer = (await generate_text(prompt)).strip()
    except Exception as exc:
        from app.services.ai.gemini import humanize_ai_error
        raise AppError(humanize_ai_error(exc), 502)
    if not answer:
        answer = "Sorry - I couldn't come up with a reply to that."

    try:
        await UsageRepository(db).record(
            workspace_id=channel.workspace_id, user_id=user.id, feature="chat_ai", credits=1
        )
    except Exception:
        pass

    message = await repo.create_message(
        channel_id=channel_id,
        sender_id=None,
        content=answer,
        thread_parent_id=body.thread_parent_id,
        reactions={},
        attachments=[],
        is_ai=True,
    )
    resp = MessageResponse.model_validate(message)
    await ws_manager.broadcast(
        str(channel_id), {"type": "message.new", "message": resp.model_dump(mode="json")}
    )
    return resp


@router.post("/channels/{channel_id}/messages/{message_id}/reactions", response_model=MessageResponse)
async def toggle_reaction(
    channel_id: uuid.UUID,
    message_id: uuid.UUID,
    body: ReactionRequest,
    current_user: CurrentUser,
    db: DbDep,
) -> MessageResponse:
    user: User = current_user  # type: ignore[assignment]
    repo = ChatRepository(db)
    channel = await repo.get_channel(channel_id)
    if channel is None:
        raise NotFoundError("Channel")
    await ensure_member(db, channel.workspace_id, user)
    message = await repo.get_message(message_id)
    if message is None or message.channel_id != channel_id:
        raise NotFoundError("Message")

    reactions = dict(message.reactions or {})
    user_key = str(user.id)
    users = list(reactions.get(body.emoji, []))
    added = user_key not in users
    if added:
        users.append(user_key)
    else:
        users.remove(user_key)
    if users:
        reactions[body.emoji] = users
    else:
        reactions.pop(body.emoji, None)
    message.reactions = reactions
    message = await repo.save(message)

    if added and message.sender_id and message.sender_id != user.id:
        actor = getattr(user, "name", None) or "Someone"
        recipient = await UserRepository(db).get_by_id(message.sender_id)
        await notify(
            db,
            workspace_id=channel.workspace_id,
            recipient=recipient,
            recipient_id=message.sender_id,
            actor_id=user.id,
            type="reaction",
            title=f"{actor} reacted {body.emoji} to your message",
            body=message.content[:200],
        )
    resp = MessageResponse.model_validate(message)
    await ws_manager.broadcast(str(channel_id), {"type": "message.update", "message": resp.model_dump(mode="json")})
    return resp
