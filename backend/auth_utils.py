"""Auth utilities: password hashing, JWT tokens, current-user dependency, brute-force tracking."""
import os
import re
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta
from fastapi import HTTPException, Request

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 30
REFRESH_TOKEN_DAYS = 7
MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_MINUTES = 15
PASSWORD_MIN_LEN = 8


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def validate_password_strength(password: str) -> None:
    if len(password) < PASSWORD_MIN_LEN:
        raise HTTPException(
            status_code=400,
            detail=f"Password must be at least {PASSWORD_MIN_LEN} characters",
        )
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        raise HTTPException(
            status_code=400,
            detail="Password must contain letters and numbers",
        )


def _secret() -> str:
    return os.environ["JWT_SECRET"]


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_MINUTES),
        "type": "access",
    }
    return jwt.encode(payload, _secret(), algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_DAYS),
        "type": "refresh",
    }
    return jwt.encode(payload, _secret(), algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, _secret(), algorithms=[JWT_ALGORITHM])


def extract_token(request: Request) -> str | None:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    return token


async def get_current_user(request: Request):
    from server import db
    token = extract_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user.pop("_id", None)
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def get_optional_user(request: Request):
    try:
        return await get_current_user(request)
    except HTTPException:
        return None


def public_user(u: dict) -> dict:
    if not u:
        return u
    return {
        "id": u.get("id"),
        "username": u.get("username"),
        "display_name": u.get("display_name") or "",
        "bio": u.get("bio") or "",
        "avatar_url": u.get("avatar_url"),
    }


# --- Brute-force helpers ------------------------------------------------

def _login_key(email: str, ip: str) -> str:
    return f"{ip}:{email.lower()}"


async def check_lockout(db, email: str, ip: str) -> None:
    row = await db.login_attempts.find_one({"key": _login_key(email, ip)})
    if not row:
        return
    if row.get("locked_until") and row["locked_until"] > datetime.now(timezone.utc).isoformat():
        raise HTTPException(
            status_code=429,
            detail=f"Too many attempts. Try again in {LOCKOUT_MINUTES} minutes.",
        )


async def record_failed_login(db, email: str, ip: str) -> None:
    key = _login_key(email, ip)
    row = await db.login_attempts.find_one({"key": key})
    now = datetime.now(timezone.utc)
    count = (row.get("count", 0) if row else 0) + 1
    update = {"key": key, "count": count, "last_at": now.isoformat()}
    if count >= MAX_LOGIN_ATTEMPTS:
        update["locked_until"] = (now + timedelta(minutes=LOCKOUT_MINUTES)).isoformat()
    await db.login_attempts.update_one({"key": key}, {"$set": update}, upsert=True)


async def clear_failed_logins(db, email: str, ip: str) -> None:
    await db.login_attempts.delete_one({"key": _login_key(email, ip)})
