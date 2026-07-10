"""Auth endpoints: register, login, logout, me, refresh."""
import os
import re
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field

from auth_utils import (
    hash_password,
    verify_password,
    validate_password_strength,
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    public_user,
    check_lockout,
    record_failed_login,
    clear_failed_logins,
    ACCESS_TOKEN_MINUTES,
    REFRESH_TOKEN_DAYS,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

USERNAME_RE = re.compile(r"^[a-z0-9_]{3,30}$")

# Cookies are "Secure" only when explicitly told we're on HTTPS (set
# COOKIE_SECURE=true once you've put the site behind TLS — see DEPLOYMENT.md
# step 7.4). Until then, a Secure cookie would silently be refused by the
# browser over plain HTTP, breaking login persistence entirely.
# SameSite=Lax (not "none") is intentional: dev talks to the backend on a
# different port of the same host, and prod proxies everything through nginx
# on one origin — neither needs cross-site cookies, and "none" requires Secure.
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "false").lower() == "true"
COOKIE_SAMESITE = "lax"


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    username: str = Field(min_length=3, max_length=30)
    display_name: str | None = Field(default=None, max_length=50)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


def _set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    common = {"httponly": True, "secure": COOKIE_SECURE, "samesite": COOKIE_SAMESITE, "path": "/"}
    response.set_cookie("access_token", access, max_age=ACCESS_TOKEN_MINUTES * 60, **common)
    response.set_cookie("refresh_token", refresh, max_age=REFRESH_TOKEN_DAYS * 24 * 3600, **common)


async def _serialize_me(user: dict) -> dict:
    from server import db
    followers = await db.follows.count_documents({"following_id": user["id"]})
    following = await db.follows.count_documents({"follower_id": user["id"]})
    posts = await db.posts.count_documents({"author_id": user["id"]})
    return {
        **public_user(user),
        "email": user.get("email"),
        "followers_count": followers,
        "following_count": following,
        "posts_count": posts,
    }


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@router.post("/register")
async def register(body: RegisterIn, request: Request, response: Response):
    from server import db
    email = body.email.lower().strip()
    username = body.username.lower().strip()
    if not USERNAME_RE.match(username):
        raise HTTPException(status_code=400, detail="Username must be 3-30 chars: a-z, 0-9, underscore")
    validate_password_strength(body.password)
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="Email already registered")
    if await db.users.find_one({"username": username}):
        raise HTTPException(status_code=409, detail="Username already taken")
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "username": username,
        "display_name": body.display_name or username,
        "bio": "",
        "avatar_url": None,
        "password_hash": hash_password(body.password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user)
    access = create_access_token(user["id"], email)
    refresh = create_refresh_token(user["id"])
    _set_auth_cookies(response, access, refresh)
    return {"user": await _serialize_me(user), "access_token": access, "refresh_token": refresh}


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    from server import db
    email = body.email.lower().strip()
    ip = _client_ip(request)
    await check_lockout(db, email, ip)
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        await record_failed_login(db, email, ip)
        raise HTTPException(status_code=401, detail="Invalid email or password")
    await clear_failed_logins(db, email, ip)
    access = create_access_token(user["id"], email)
    refresh = create_refresh_token(user["id"])
    _set_auth_cookies(response, access, refresh)
    return {"user": await _serialize_me(user), "access_token": access, "refresh_token": refresh}


@router.post("/refresh")
async def refresh(request: Request, response: Response):
    from server import db
    token = request.cookies.get("refresh_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Missing refresh token")
    try:
        import jwt
        payload = decode_token(token)
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token type")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    user = await db.users.find_one({"id": payload["sub"]})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    access = create_access_token(user["id"], user["email"])
    response.set_cookie(
        "access_token", access,
        httponly=True, secure=COOKIE_SECURE, samesite=COOKIE_SAMESITE,
        path="/", max_age=ACCESS_TOKEN_MINUTES * 60,
    )
    return {"access_token": access}


@router.post("/logout")
async def logout(response: Response, _user=Depends(get_current_user)):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"ok": True}


@router.get("/me")
async def me(user=Depends(get_current_user)):
    return await _serialize_me(user)
