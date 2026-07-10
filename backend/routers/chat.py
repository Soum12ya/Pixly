"""Realtime chat between mutual followers.

- REST endpoints for listing conversations, fetching history, marking read
- WebSocket endpoint /api/ws for realtime message delivery
- Only mutual followers (each user follows the other) may open a conversation
- In-memory connection registry (single worker). For multi-worker deployments,
  swap the registry for a Redis pub/sub bus (see DEPLOYMENT.md).
"""
import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Dict, Set

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from auth_utils import decode_token, get_current_user, public_user

router = APIRouter(prefix="/api/chat", tags=["chat"])


# --- Connection registry (in-memory) ---
class ConnectionRegistry:
    def __init__(self) -> None:
        self._by_user: Dict[str, Set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def add(self, user_id: str, ws: WebSocket) -> None:
        async with self._lock:
            self._by_user.setdefault(user_id, set()).add(ws)

    async def remove(self, user_id: str, ws: WebSocket) -> None:
        async with self._lock:
            if user_id in self._by_user:
                self._by_user[user_id].discard(ws)
                if not self._by_user[user_id]:
                    self._by_user.pop(user_id, None)

    async def send_to(self, user_id: str, payload: dict) -> None:
        conns = list(self._by_user.get(user_id, set()))
        for ws in conns:
            try:
                await ws.send_json(payload)
            except Exception:
                pass


registry = ConnectionRegistry()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def _mutuals(db, a: str, b: str) -> bool:
    """True if a and b follow each other."""
    if a == b:
        return False
    ab = await db.follows.find_one({"follower_id": a, "following_id": b})
    ba = await db.follows.find_one({"follower_id": b, "following_id": a})
    return bool(ab and ba)


async def _find_or_create_conversation(db, a: str, b: str) -> dict:
    parts = sorted([a, b])
    conv = await db.conversations.find_one({"participants": parts})
    if conv:
        conv.pop("_id", None)
        return conv
    conv = {
        "id": str(uuid.uuid4()),
        "participants": parts,
        "created_at": _now(),
        "last_message_at": _now(),
        "last_message_text": "",
    }
    await db.conversations.insert_one(conv)
    conv.pop("_id", None)
    return conv


async def _hydrate_conversation(db, conv: dict, viewer_id: str) -> dict:
    other_id = [p for p in conv["participants"] if p != viewer_id]
    other_id = other_id[0] if other_id else viewer_id
    other = await db.users.find_one({"id": other_id})
    unread = await db.messages.count_documents({
        "conversation_id": conv["id"],
        "sender_id": {"$ne": viewer_id},
        "read_by": {"$ne": viewer_id},
    })
    return {
        "id": conv["id"],
        "other_user": public_user(other) if other else None,
        "last_message_at": conv.get("last_message_at"),
        "last_message_text": conv.get("last_message_text", ""),
        "unread_count": unread,
    }


class StartConversationIn(BaseModel):
    username: str


class MessageIn(BaseModel):
    conversation_id: str
    text: str = Field(min_length=1, max_length=2000)


@router.get("/conversations")
async def list_conversations(user=Depends(get_current_user)):
    from server import db
    cur = db.conversations.find({"participants": user["id"]}).sort("last_message_at", -1)
    out = []
    async for c in cur:
        c.pop("_id", None)
        out.append(await _hydrate_conversation(db, c, user["id"]))
    return {"conversations": out}


@router.post("/conversations")
async def start_conversation(body: StartConversationIn, user=Depends(get_current_user)):
    from server import db
    other = await db.users.find_one({"username": body.username.lower()})
    if not other:
        raise HTTPException(status_code=404, detail="User not found")
    if not await _mutuals(db, user["id"], other["id"]):
        raise HTTPException(status_code=403, detail="You can only DM mutual followers")
    conv = await _find_or_create_conversation(db, user["id"], other["id"])
    return await _hydrate_conversation(db, conv, user["id"])


@router.get("/conversations/{conv_id}/messages")
async def get_messages(conv_id: str, limit: int = 50, user=Depends(get_current_user)):
    from server import db
    conv = await db.conversations.find_one({"id": conv_id})
    if not conv or user["id"] not in conv["participants"]:
        raise HTTPException(status_code=404, detail="Conversation not found")
    cur = db.messages.find({"conversation_id": conv_id}).sort("created_at", 1).limit(min(limit, 200))
    msgs = []
    async for m in cur:
        m.pop("_id", None)
        msgs.append(m)
    # Mark as read
    await db.messages.update_many(
        {"conversation_id": conv_id, "sender_id": {"$ne": user["id"]}, "read_by": {"$ne": user["id"]}},
        {"$addToSet": {"read_by": user["id"]}},
    )
    return {"messages": msgs}


async def _persist_and_deliver_message(db, sender_id: str, body: MessageIn) -> dict:
    conv = await db.conversations.find_one({"id": body.conversation_id})
    if not conv or sender_id not in conv["participants"]:
        raise HTTPException(status_code=404, detail="Conversation not found")
    other_id = [p for p in conv["participants"] if p != sender_id][0]
    if not await _mutuals(db, sender_id, other_id):
        raise HTTPException(status_code=403, detail="Users are no longer mutual followers")
    msg = {
        "id": str(uuid.uuid4()),
        "conversation_id": conv["id"],
        "sender_id": sender_id,
        "text": body.text.strip(),
        "created_at": _now(),
        "read_by": [sender_id],
    }
    await db.messages.insert_one(msg)
    await db.conversations.update_one(
        {"id": conv["id"]},
        {"$set": {"last_message_at": msg["created_at"], "last_message_text": msg["text"]}},
    )
    msg.pop("_id", None)
    # Deliver via WS to both participants
    payload = {"type": "message", "message": msg}
    for uid in conv["participants"]:
        await registry.send_to(uid, payload)
    return msg


@router.post("/messages")
async def send_message(body: MessageIn, user=Depends(get_current_user)):
    from server import db
    return await _persist_and_deliver_message(db, user["id"], body)


# --- WebSocket endpoint ---
@router.websocket("/ws")
async def chat_ws(ws: WebSocket, token: str | None = None):
    # Authenticate: token via query param or `Authorization` subprotocol header
    from server import db
    if not token:
        auth = ws.headers.get("authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        # Also allow access_token cookie
        token = ws.cookies.get("access_token")
    try:
        payload = decode_token(token) if token else None
        if not payload or payload.get("type") != "access":
            raise ValueError("bad token")
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise ValueError("no user")
    except Exception:
        await ws.close(code=4401)
        return

    await ws.accept()
    user_id = user["id"]
    await registry.add(user_id, ws)
    try:
        await ws.send_json({"type": "hello", "user_id": user_id})
        while True:
            raw = await ws.receive_text()
            try:
                data = json.loads(raw)
            except Exception:
                await ws.send_json({"type": "error", "detail": "Invalid JSON"})
                continue
            if data.get("type") == "message":
                try:
                    body = MessageIn(
                        conversation_id=data["conversation_id"],
                        text=data["text"],
                    )
                    msg = await _persist_and_deliver_message(db, user_id, body)
                    # Also echo an ack back to sender explicitly
                    await ws.send_json({"type": "ack", "message": msg})
                except HTTPException as e:
                    await ws.send_json({"type": "error", "detail": e.detail})
                except Exception as e:
                    await ws.send_json({"type": "error", "detail": str(e)})
            elif data.get("type") == "ping":
                await ws.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        await registry.remove(user_id, ws)
