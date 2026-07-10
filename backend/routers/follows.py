"""Follow / Unfollow endpoints and follower/following lists."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request

from auth_utils import get_current_user, get_optional_user, public_user

router = APIRouter(prefix="/api/users", tags=["follows"])


@router.post("/{username}/follow")
async def follow(username: str, user=Depends(get_current_user)):
    from server import db
    target = await db.users.find_one({"username": username.lower()})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if target["id"] == user["id"]:
        raise HTTPException(status_code=400, detail="You cannot follow yourself")
    existing = await db.follows.find_one(
        {"follower_id": user["id"], "following_id": target["id"]}
    )
    if existing:
        raise HTTPException(status_code=409, detail="Already following")
    await db.follows.insert_one(
        {
            "follower_id": user["id"],
            "following_id": target["id"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    followers = await db.follows.count_documents({"following_id": target["id"]})
    return {"ok": True, "followers_count": followers}


@router.delete("/{username}/follow")
async def unfollow(username: str, user=Depends(get_current_user)):
    from server import db
    target = await db.users.find_one({"username": username.lower()})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    res = await db.follows.delete_one(
        {"follower_id": user["id"], "following_id": target["id"]}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Not following")
    followers = await db.follows.count_documents({"following_id": target["id"]})
    return {"ok": True, "followers_count": followers}


async def _list_with_status(user_ids: list[str], viewer: dict | None) -> list[dict]:
    from server import db
    viewer_following = set()
    if viewer:
        async for f in db.follows.find({"follower_id": viewer["id"]}):
            viewer_following.add(f["following_id"])
    out = []
    async for u in db.users.find({"id": {"$in": user_ids}}):
        p = public_user(u)
        p["is_following"] = (u["id"] in viewer_following) if viewer else None
        p["is_me"] = bool(viewer and viewer["id"] == u["id"])
        out.append(p)
    # Preserve requested order
    order = {uid: i for i, uid in enumerate(user_ids)}
    out.sort(key=lambda x: order.get(x["id"], 0))
    return out


@router.get("/{username}/followers")
async def followers_list(username: str, request: Request, limit: int = 50):
    from server import db
    target = await db.users.find_one({"username": username.lower()})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    ids = []
    async for f in (
        db.follows.find({"following_id": target["id"]})
        .sort("created_at", -1)
        .limit(min(limit, 200))
    ):
        ids.append(f["follower_id"])
    viewer = await get_optional_user(request)
    return {"users": await _list_with_status(ids, viewer)}


@router.get("/{username}/following")
async def following_list(username: str, request: Request, limit: int = 50):
    from server import db
    target = await db.users.find_one({"username": username.lower()})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    ids = []
    async for f in (
        db.follows.find({"follower_id": target["id"]})
        .sort("created_at", -1)
        .limit(min(limit, 200))
    ):
        ids.append(f["following_id"])
    viewer = await get_optional_user(request)
    return {"users": await _list_with_status(ids, viewer)}
