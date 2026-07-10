"""Post endpoints: create, list, get."""
import io
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from PIL import Image

from auth_utils import get_current_user, get_optional_user, public_user

router = APIRouter(tags=["posts"])

UPLOADS = Path(os.environ.get("UPLOADS_DIR", "/app/backend/uploads"))
ORIG_DIR = UPLOADS / "posts" / "orig"
THUMB_DIR = UPLOADS / "posts" / "thumbs"
ORIG_DIR.mkdir(parents=True, exist_ok=True)
THUMB_DIR.mkdir(parents=True, exist_ok=True)


def _make_thumbnail(post_id: str, orig_path: str, db_uri: str, db_name: str) -> None:
    from pymongo import MongoClient
    try:
        img = Image.open(orig_path).convert("RGB")
        w, h = img.size
        side = min(w, h)
        left = (w - side) // 2
        top = (h - side) // 2
        img = img.crop((left, top, left + side, top + side)).resize((400, 400), Image.LANCZOS)
        out = THUMB_DIR / f"{post_id}.jpg"
        img.save(out, "JPEG", quality=82)
        thumb_url = f"/api/uploads/posts/thumbs/{post_id}.jpg"
        client = MongoClient(db_uri)
        client[db_name].posts.update_one({"id": post_id}, {"$set": {"thumb_url": thumb_url}})
        client.close()
    except Exception as e:
        print(f"[thumbnail worker] failed for {post_id}: {e}")


async def _hydrate_post(post: dict, viewer_id: str | None = None) -> dict:
    from server import db
    author = await db.users.find_one({"id": post["author_id"]})
    like_count = await db.likes.count_documents({"post_id": post["id"]})
    comment_count = await db.comments.count_documents({"post_id": post["id"]})
    liked_by_me = False
    if viewer_id:
        liked_by_me = (
            await db.likes.find_one({"post_id": post["id"], "user_id": viewer_id})
        ) is not None
    return {
        "id": post["id"],
        "author_id": post["author_id"],
        "author": public_user(author) if author else None,
        "caption": post.get("caption", ""),
        "image_url": post["image_url"],
        "thumb_url": post.get("thumb_url"),
        "like_count": like_count,
        "comment_count": comment_count,
        "liked_by_me": liked_by_me,
        "created_at": post["created_at"],
    }


@router.post("/api/posts")
async def create_post(
    background_tasks: BackgroundTasks,
    image: UploadFile = File(...),
    caption: str = Form(""),
    user=Depends(get_current_user),
):
    from server import db
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")
    if len(caption) > 500:
        raise HTTPException(status_code=400, detail="Caption too long (max 500 chars)")
    raw = await image.read()
    if len(raw) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image must be under 15 MB")
    try:
        img = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image")
    max_side = 1600
    if max(img.size) > max_side:
        img.thumbnail((max_side, max_side), Image.LANCZOS)
    post_id = str(uuid.uuid4())
    orig_path = ORIG_DIR / f"{post_id}.jpg"
    img.save(orig_path, "JPEG", quality=88)
    doc = {
        "id": post_id,
        "author_id": user["id"],
        "caption": caption.strip(),
        "image_url": f"/api/uploads/posts/orig/{post_id}.jpg",
        "thumb_url": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.posts.insert_one(doc)
    background_tasks.add_task(
        _make_thumbnail,
        post_id,
        str(orig_path),
        os.environ["MONGO_URL"],
        os.environ["DB_NAME"],
    )
    return await _hydrate_post(doc, user["id"])


@router.get("/api/posts/{post_id}")
async def get_post(post_id: str, request: Request):
    from server import db
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="Post not found")
    viewer = await get_optional_user(request)
    return await _hydrate_post(post, viewer["id"] if viewer else None)


@router.get("/api/users/{username}/posts")
async def get_user_posts(username: str, request: Request, limit: int = 30, cursor: str | None = None):
    from server import db
    user = await db.users.find_one({"username": username.lower()})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    query = {"author_id": user["id"]}
    if cursor:
        query["created_at"] = {"$lt": cursor}
    cur = db.posts.find(query).sort("created_at", -1).limit(min(limit, 60))
    viewer = await get_optional_user(request)
    viewer_id = viewer["id"] if viewer else None
    posts = []
    async for p in cur:
        p.pop("_id", None)
        posts.append(await _hydrate_post(p, viewer_id))
    next_cursor = posts[-1]["created_at"] if len(posts) >= limit else None
    return {"posts": posts, "next_cursor": next_cursor}


@router.get("/api/feed")
async def get_feed(limit: int = 20, cursor: str | None = None, user=Depends(get_current_user)):
    from server import db
    following_ids = [user["id"]]
    async for f in db.follows.find({"follower_id": user["id"]}):
        following_ids.append(f["following_id"])
    query = {"author_id": {"$in": following_ids}}
    if cursor:
        query["created_at"] = {"$lt": cursor}
    cur = db.posts.find(query).sort("created_at", -1).limit(min(limit, 40))
    posts = []
    async for p in cur:
        p.pop("_id", None)
        posts.append(await _hydrate_post(p, user["id"]))
    next_cursor = posts[-1]["created_at"] if len(posts) >= limit else None
    return {"posts": posts, "next_cursor": next_cursor}


@router.get("/api/explore")
async def get_explore(request: Request, limit: int = 24):
    from server import db
    cur = db.posts.find({}).sort("created_at", -1).limit(min(limit, 60))
    viewer = await get_optional_user(request)
    viewer_id = viewer["id"] if viewer else None
    posts = []
    async for p in cur:
        p.pop("_id", None)
        posts.append(await _hydrate_post(p, viewer_id))
    return {"posts": posts}
