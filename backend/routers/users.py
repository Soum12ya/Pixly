"""User profile endpoints."""
import os
import re
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from PIL import Image
import io

from auth_utils import get_current_user, get_optional_user, public_user

router = APIRouter(prefix="/api/users", tags=["users"])

USERNAME_RE = re.compile(r"^[a-z0-9_]{3,30}$")
UPLOADS = Path(os.environ.get("UPLOADS_DIR", "/app/backend/uploads"))
AVATARS_DIR = UPLOADS / "avatars"
AVATARS_DIR.mkdir(parents=True, exist_ok=True)


class UpdateProfileIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=50)
    bio: str | None = Field(default=None, max_length=160)
    username: str | None = Field(default=None, min_length=3, max_length=30)


async def _profile_payload(user: dict, viewer: dict | None):
    from server import db
    followers = await db.follows.count_documents({"following_id": user["id"]})
    following = await db.follows.count_documents({"follower_id": user["id"]})
    posts = await db.posts.count_documents({"author_id": user["id"]})
    is_following = None
    if viewer and viewer["id"] != user["id"]:
        is_following = (
            await db.follows.find_one(
                {"follower_id": viewer["id"], "following_id": user["id"]}
            )
        ) is not None
    return {
        **public_user(user),
        "followers_count": followers,
        "following_count": following,
        "posts_count": posts,
        "is_following": is_following,
        "is_me": bool(viewer and viewer["id"] == user["id"]),
    }


@router.get("/{username}")
async def get_profile(username: str, request: Request):
    from server import db
    user = await db.users.find_one({"username": username.lower()})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    viewer = await get_optional_user(request)
    return await _profile_payload(user, viewer)


@router.patch("/me")
async def update_me(body: UpdateProfileIn, user=Depends(get_current_user)):
    from server import db
    updates = {}
    if body.display_name is not None:
        updates["display_name"] = body.display_name.strip()
    if body.bio is not None:
        updates["bio"] = body.bio.strip()
    if body.username is not None:
        new_username = body.username.lower().strip()
        if not USERNAME_RE.match(new_username):
            raise HTTPException(status_code=400, detail="Invalid username format")
        if new_username != user["username"]:
            existing = await db.users.find_one({"username": new_username})
            if existing:
                raise HTTPException(status_code=409, detail="Username already taken")
            updates["username"] = new_username
    if updates:
        await db.users.update_one({"id": user["id"]}, {"$set": updates})
    fresh = await db.users.find_one({"id": user["id"]})
    fresh.pop("_id", None)
    fresh.pop("password_hash", None)
    return await _profile_payload(fresh, fresh)


@router.post("/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    user=Depends(get_current_user),
):
    from server import db
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")
    raw = await file.read()
    if len(raw) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Avatar must be under 8 MB")
    try:
        img = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image")
    # Square center crop
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side)).resize((512, 512), Image.LANCZOS)
    filename = f"{user['id']}.jpg"
    path = AVATARS_DIR / filename
    img.save(path, "JPEG", quality=88)
    avatar_url = f"/api/uploads/avatars/{filename}"
    await db.users.update_one({"id": user["id"]}, {"$set": {"avatar_url": avatar_url}})
    return {"avatar_url": avatar_url}
