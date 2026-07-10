"""Likes on posts."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from auth_utils import get_current_user

from pymongo.errors import DuplicateKeyError

router = APIRouter(prefix="/api/posts", tags=["likes"])


@router.post("/{post_id}/like")
async def like_post(post_id: str, user=Depends(get_current_user)):
    from server import db
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    try:
        await db.likes.insert_one({
            "post_id": post_id,
            "user_id": user["id"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    except DuplicateKeyError:
        pass  # already liked — idempotent
    count = await db.likes.count_documents({"post_id": post_id})
    return {"ok": True, "like_count": count, "liked": True}


@router.delete("/{post_id}/like")
async def unlike_post(post_id: str, user=Depends(get_current_user)):
    from server import db
    await db.likes.delete_one({"post_id": post_id, "user_id": user["id"]})
    count = await db.likes.count_documents({"post_id": post_id})
    return {"ok": True, "like_count": count, "liked": False}


@router.get("/{post_id}/likes")
async def list_likers(post_id: str, limit: int = 50):
    from server import db
    cur = db.likes.find({"post_id": post_id}).sort("created_at", -1).limit(min(limit, 200))
    user_ids = []
    async for r in cur:
        user_ids.append(r["user_id"])
    users = []
    async for u in db.users.find({"id": {"$in": user_ids}}):
        users.append({
            "id": u["id"],
            "username": u["username"],
            "display_name": u.get("display_name") or "",
            "avatar_url": u.get("avatar_url"),
        })
    return {"users": users}
