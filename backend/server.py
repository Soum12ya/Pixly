"""Pixly backend entry point."""
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import logging
import os
import uuid
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from motor.motor_asyncio import AsyncIOMotorClient
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.cors import CORSMiddleware

from auth_utils import hash_password

# --- MongoDB connection ---
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# --- Uploads dir ---
UPLOADS_DIR = Path(os.environ.get("UPLOADS_DIR", "/app/backend/uploads"))
for sub in ("avatars", "posts/orig", "posts/thumbs", "stories"):
    (UPLOADS_DIR / sub).mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Pixly API", version="1.0.0")

# --- Static uploads served under /api/uploads ---
app.mount("/api/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


# --- Security headers ---
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return response


app.add_middleware(SecurityHeadersMiddleware)

# --- Routers ---
from routers.auth import router as auth_router  # noqa: E402
from routers.users import router as users_router  # noqa: E402
from routers.posts import router as posts_router  # noqa: E402
from routers.follows import router as follows_router  # noqa: E402
from routers.likes import router as likes_router  # noqa: E402
from routers.comments import router as comments_router  # noqa: E402
from routers.stories import router as stories_router  # noqa: E402
from routers.chat import router as chat_router  # noqa: E402

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(follows_router)
app.include_router(likes_router)
app.include_router(comments_router)
app.include_router(stories_router)
app.include_router(chat_router)
app.include_router(posts_router)


@app.get("/api/")
async def root():
    return {"app": "Pixly", "version": "1.0.0", "status": "ok"}


@app.get("/api/health")
async def health():
    try:
        await db.command("ping")
        return {"ok": True, "db": "up"}
    except Exception as e:
        return {"ok": False, "db": str(e)}


# --- CORS ---
raw_origins = os.environ.get("CORS_ORIGINS", "*")
if raw_origins.strip() == "*":
    origins = ["*"]
    allow_credentials = False  # browsers reject "*" + credentials
else:
    origins = [o.strip() for o in raw_origins.split(",") if o.strip()]
    allow_credentials = True

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("pixly")


@app.on_event("startup")
async def on_startup():
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("username", unique=True)
    await db.users.create_index("id", unique=True)
    await db.posts.create_index("id", unique=True)
    await db.posts.create_index([("author_id", 1), ("created_at", -1)])
    await db.follows.create_index([("follower_id", 1), ("following_id", 1)], unique=True)
    await db.follows.create_index("following_id")
    await db.likes.create_index([("post_id", 1), ("user_id", 1)], unique=True)
    await db.likes.create_index("post_id")
    await db.comments.create_index("id", unique=True)
    await db.comments.create_index([("post_id", 1), ("created_at", 1)])
    await db.stories.create_index("id", unique=True)
    await db.stories.create_index("author_id")
    await db.stories.create_index("expires_at")
    await db.conversations.create_index("participants")
    await db.conversations.create_index("id", unique=True)
    await db.messages.create_index("id", unique=True)
    await db.messages.create_index([("conversation_id", 1), ("created_at", 1)])
    await db.login_attempts.create_index("key", unique=True)

    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@pixly.app").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin@1234")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "username": "admin",
            "display_name": "Pixly Admin",
            "bio": "keeper of the grid.",
            "avatar_url": None,
            "password_hash": hash_password(admin_password),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Seeded admin user %s", admin_email)


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
