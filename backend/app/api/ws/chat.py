from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.user import User
from app.repositories.chat import ChatRepository
from app.schemas.chat import MessageResponse
from app.services.auth.tokens import decode_token

router = APIRouter()


class ConnectionManager:
    def __init__(self) -> None:
        self.active: dict[str, list[WebSocket]] = {}

    async def connect(self, ws: WebSocket, channel_id: str) -> None:
        await ws.accept()
        self.active.setdefault(channel_id, []).append(ws)

    def disconnect(self, ws: WebSocket, channel_id: str) -> None:
        conns = self.active.get(channel_id)
        if conns and ws in conns:
            conns.remove(ws)
        if conns is not None and not conns:
            self.active.pop(channel_id, None)

    async def broadcast(self, channel_id: str, data: dict) -> None:
        for ws in list(self.active.get(channel_id, [])):
            try:
                await ws.send_json(data)
            except Exception:
                self.disconnect(ws, channel_id)


manager = ConnectionManager()


async def _verify_ws_user(token: str, db: AsyncSession) -> User | None:
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            return None
        user = await db.get(User, uuid.UUID(payload["sub"]))
        if user and user.is_active:
            return user
    except Exception:
        return None
    return None


@router.websocket("/chat/{channel_id}")
async def websocket_chat(
    ws: WebSocket, channel_id: str, token: str, db: AsyncSession = Depends(get_db)
) -> None:
    user = await _verify_ws_user(token, db)
    if user is None:
        await ws.close(code=4401)
        return

    try:
        cid = uuid.UUID(channel_id)
    except ValueError:
        await ws.close(code=4400)
        return

    repo = ChatRepository(db)
    channel = await repo.get_channel(cid)
    if channel is None:
        await ws.close(code=4404)
        return

    await manager.connect(ws, channel_id)
    await manager.broadcast(channel_id, {"type": "user.joined", "user_id": str(user.id)})

    try:
        while True:
            data = await ws.receive_json()
            kind = data.get("type")

            if kind == "message":
                content = (data.get("content") or "").strip()
                attachments = data.get("attachments") or []
                if not content and not attachments:
                    continue
                message = await repo.create_message(
                    channel_id=cid,
                    sender_id=user.id,
                    content=content,
                    thread_parent_id=None,
                    reactions={},
                    attachments=attachments,
                )
                await db.commit()
                payload = MessageResponse.model_validate(message).model_dump(mode="json")
                await manager.broadcast(channel_id, {"type": "message.new", "message": payload})

            elif kind in {"typing.start", "typing.stop"}:
                await manager.broadcast(
                    channel_id,
                    {"type": kind, "user_id": str(user.id), "user_name": user.name or "Someone"},
                )
    except WebSocketDisconnect:
        manager.disconnect(ws, channel_id)
        await manager.broadcast(channel_id, {"type": "user.left", "user_id": str(user.id)})
