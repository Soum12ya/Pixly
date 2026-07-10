"""Stories: photo (jpg) or video (30s max, mp4/webm). Expire after 24h."""
import io
import os
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from PIL import Image

from auth_utils import get_current_user, public_user

router = APIRouter(prefix="/api/stories", tags=["stories"])

UPLOADS = Path(os.environ.get("UPLOADS_DIR", "/app/backend/uploads"))
STORIES_DIR = UPLOADS / "stories"
STORIES_DIR.mkdir(parents=True, exist_ok=True)

STORY_TTL_HOURS = 24
MAX_VIDEO_MB = 50
MAX_IMAGE_MB = 8


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _expiry_iso() -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=STORY_TTL_HOURS)).isoformat()


async def _hydrate(story: dict) -> dict:
    from server import db
    author = await db.users.find_one({"id": story["author_id"]})
    return {
        "id": story["id"],
        "author_id": story["author_id"],
        "author": public_user(author) if author else None,
        "kind": story["kind"],
        "media_url": story["media_url"],
        "duration": story.get("duration"),
        "created_at": story["created_at"],
        "expires_at": story["expires_at"],
    }


@router.post("")
async def create_story(
    file: UploadFile = File(...),
    kind: str = Form(...),           # "photo" | "video"
    duration: float | None = Form(None),
    user=Depends(get_current_user),
):
    if kind not in ("photo", "video"):
        raise HTTPException(status_code=400, detail="kind must be 'photo' or 'video'")
    raw = await file.read()

    if kind == "photo":
        if not file.content_type or not file.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="Photo story must be an image")
        if len(raw) > MAX_IMAGE_MB * 1024 * 1024:
            raise HTTPException(status_code=400, detail=f"Image over {MAX_IMAGE_MB}MB")
        try:
            img = Image.open(io.BytesIO(raw)).convert("RGB")
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid image")
        # 9:16 friendly resize (max 1080 wide)
        if max(img.size) > 1920:
            img.thumbnail((1920, 1920), Image.LANCZOS)
        sid = str(uuid.uuid4())
        out = STORIES_DIR / f"{sid}.jpg"
        img.save(out, "JPEG", quality=88)
        media_url = f"/api/uploads/stories/{sid}.jpg"
    else:  # video
        if not file.content_type or not file.content_type.startswith("video/"):
            raise HTTPException(status_code=400, detail="Video story must be a video")
        if len(raw) > MAX_VIDEO_MB * 1024 * 1024:
            raise HTTPException(status_code=400, detail=f"Video over {MAX_VIDEO_MB}MB")
        if duration is not None and duration > 30.5:
            raise HTTPException(status_code=400, detail="Video exceeds 30 seconds")
        ext = ".mp4" if "mp4" in (file.content_type or "") else ".webm"
        sid = str(uuid.uuid4())
        out = STORIES_DIR / f"{sid}{ext}"
        out.write_bytes(raw)
        media_url = f"/api/uploads/stories/{sid}{ext}"

    doc = {
        "id": sid,
        "author_id": user["id"],
        "kind": kind,
        "media_url": media_url,
        "duration": duration,
        "created_at": _now_iso(),
        "expires_at": _expiry_iso(),
    }
    from server import db
    await db.stories.insert_one(doc)
    return await _hydrate(doc)


@router.get("/feed")
async def stories_feed(user=Depends(get_current_user)):
    """Group active stories by author for followed users + self."""
    from server import db
    following_ids = [user["id"]]
    async for f in db.follows.find({"follower_id": user["id"]}):
        following_ids.append(f["following_id"])
    now = _now_iso()
    cur = db.stories.find(
        {"author_id": {"$in": following_ids}, "expires_at": {"$gt": now}}
    ).sort("created_at", 1)
    grouped: dict[str, list] = {}
    async for s in cur:
        s.pop("_id", None)
        grouped.setdefault(s["author_id"], []).append(s)
    reels = []
    for author_id, items in grouped.items():
        author = await db.users.find_one({"id": author_id})
        reels.append({
            "author": public_user(author) if author else None,
            "count": len(items),
            "latest_at": items[-1]["created_at"],
            "stories": [await _hydrate(s) for s in items],
        })
    reels.sort(key=lambda r: (r["author"]["id"] != user["id"], -_ts(r["latest_at"])))
    return {"reels": reels}


def _ts(iso: str) -> float:
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp()
    except Exception:
        return 0


@router.get("/user/{username}")
async def user_stories(username: str):
    from server import db
    user = await db.users.find_one({"username": username.lower()})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    now = _now_iso()
    cur = db.stories.find(
        {"author_id": user["id"], "expires_at": {"$gt": now}}
    ).sort("created_at", 1)
    out = []
    async for s in cur:
        s.pop("_id", None)
        out.append(await _hydrate(s))
    return {"stories": out}


@router.delete("/{story_id}")
async def delete_story(story_id: str, user=Depends(get_current_user)):
    from server import db
    story = await db.stories.find_one({"id": story_id})
    if not story:
        raise HTTPException(status_code=404, detail="Story not found")
    if story["author_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Not allowed")
    await db.stories.delete_one({"id": story_id})
    return {"ok": True}
