"""Comments on posts."""
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth_utils import get_current_user, public_user

router = APIRouter(prefix="/api/posts", tags=["comments"])


class CommentIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)


async def _hydrate(comment: dict) -> dict:
    from server import db
    author = await db.users.find_one({"id": comment["author_id"]})
    return {
        "id": comment["id"],
        "post_id": comment["post_id"],
        "author_id": comment["author_id"],
        "author": public_user(author) if author else None,
        "text": comment["text"],
        "created_at": comment["created_at"],
    }


@router.post("/{post_id}/comments")
async def add_comment(post_id: str, body: CommentIn, user=Depends(get_current_user)):
    from server import db
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    doc = {
        "id": str(uuid.uuid4()),
        "post_id": post_id,
        "author_id": user["id"],
        "text": body.text.strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.comments.insert_one(doc)
    count = await db.comments.count_documents({"post_id": post_id})
    return {"comment": await _hydrate(doc), "comment_count": count}


@router.get("/{post_id}/comments")
async def list_comments(post_id: str, limit: int = 50):
    from server import db
    cur = db.comments.find({"post_id": post_id}).sort("created_at", 1).limit(min(limit, 200))
    out = []
    async for c in cur:
        c.pop("_id", None)
        out.append(await _hydrate(c))
    return {"comments": out}


@router.delete("/{post_id}/comments/{comment_id}")
async def delete_comment(post_id: str, comment_id: str, user=Depends(get_current_user)):
    from server import db
    comment = await db.comments.find_one({"id": comment_id, "post_id": post_id})
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    post = await db.posts.find_one({"id": post_id})
    if comment["author_id"] != user["id"] and (not post or post["author_id"] != user["id"]):
        raise HTTPException(status_code=403, detail="Not allowed")
    await db.comments.delete_one({"id": comment_id})
    count = await db.comments.count_documents({"post_id": post_id})
    return {"ok": True, "comment_count": count}
