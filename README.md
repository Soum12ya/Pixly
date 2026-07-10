# Pixly

A full-stack, production-shaped photo-sharing social platform — think Instagram's core loop (profiles, posts, follows, likes, comments, stories, DMs) built from scratch with a real auth system, real-time chat, and a real deployment pipeline. The UI leans into a **Neo-Brutalist editorial aesthetic** — bold type, hard borders, high-contrast layout — rather than a generic template look.

**Live demo:** _add your deployed URL here once you have one_
**Stack:** FastAPI · MongoDB (Motor async driver) · React · Docker · Nginx

---

## Why this project

Most portfolio CRUD apps stop at "login + posts." This one goes further on purpose, into the parts that actually separate a toy project from something closer to production:

- A **real JWT auth system** — short-lived access tokens, long-lived refresh tokens, brute-force lockout, and a proper forgot-password flow with hashed, single-use, time-limited reset tokens (never a plaintext token stored anywhere).
- A **real-time feature done properly** — WebSocket-based chat with an in-memory connection registry, gated so only mutual followers can message each other.
- **Production infrastructure, not just app code** — two separate Docker Compose files (dev with hot-reload vs. prod), an Nginx reverse proxy handling routing and WebSocket upgrades, environment-driven security config (cookies only get `Secure` once HTTPS is actually in front of the app), and a documented path to horizontal scaling.
- **Debugged and hardened, not just written** — this project went through a real audit pass that caught and fixed several bugs that would have broken it in production: a phantom dependency that failed the Docker build, a missing image-processing library, missing WebSocket protocol support, and a cookie security misconfiguration that silently broke login persistence over plain HTTP.

---

## Features

| Area | What's implemented |
|---|---|
| **Auth** | Register/login with JWT access + refresh tokens, brute-force lockout after repeated failed logins, forgot/reset password via emailed hashed single-use expiring tokens, secure cookie handling that adapts to HTTP (dev) vs HTTPS (prod) |
| **Profiles** | Bio, avatar upload with server-side image validation and resizing (Pillow) |
| **Posts** | Image upload with async thumbnail generation (400x400), captions, cursor-based pagination (not offset — stays fast as the dataset grows) |
| **Social graph** | Follow/unfollow, followers/following lists, optimistic UI updates |
| **Engagement** | Likes, comments |
| **Stories** | Photo or 30s video, 24-hour auto-expiry |
| **Chat** | Real-time WebSocket messaging, restricted to mutual followers, in-memory connection registry |
| **Feed & Explore** | Personalized feed from followed accounts, a discovery/explore view |
| **UI** | Dark/light theme, responsive design, Neo-Brutalist editorial design system on Radix UI primitives + Tailwind |

---

## Architecture

```
                        Nginx (reverse proxy, WebSocket upgrade, TLS termination)
                          |
             -------------+-------------
             |                         |
      React frontend           FastAPI backend
      (static build)           (async, uvicorn)
                                       |
                              MongoDB (Motor, async)
```

- **Backend**: FastAPI, fully async, with routers split by domain (auth, users, posts, follows, likes, comments, stories, chat). MongoDB accessed via Motor (the async driver) — no blocking calls in request handlers.
- **Frontend**: React (Create React App + craco), React Router, Tailwind CSS, Radix UI component primitives, Axios with an interceptor-based token refresh flow.
- **Realtime**: native FastAPI WebSocket endpoint, not a third-party service — messages are pushed to an in-memory per-user connection registry.
- **Deployment**: Docker Compose for both dev (hot-reload, exposed Mongo port for local inspection) and prod (Nginx as the only public entrypoint, Mongo isolated on the internal Docker network, backend horizontally scalable via `--scale backend=N`).

---

## Tech stack in detail

**Backend**
- FastAPI (async Python web framework)
- MongoDB + Motor (async driver, no ORM overhead)
- PyJWT + bcrypt (auth)
- Pillow (image processing)
- Native WebSockets (FastAPI/Starlette)
- Uvicorn (ASGI server)

**Frontend**
- React 18 (CRA + craco)
- React Router v6
- Tailwind CSS
- Radix UI + shadcn-style component patterns
- TanStack Query
- Axios

**Infrastructure**
- Docker & Docker Compose
- Nginx (reverse proxy, WebSocket upgrade, static asset serving)
- MongoDB 7

---

## Running it locally

```bash
git clone https://github.com/<your-username>/pixly.git
cd pixly
cp .env.example .env
# edit .env: set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up --build
```
Then open `http://localhost:3000`. Full environment variables and production deployment steps (including HTTPS) are documented in `DEPLOYMENT.md`.

---

## Engineering notes: bugs found and fixed

This project went through a real debugging pass rather than being assumed "done" once it ran once. Worth knowing for anyone reading the commit history or asking about it in an interview:

1. **A non-existent pinned dependency was silently breaking the Docker build.** `requirements.txt` pinned a package version that was never publicly published and wasn't even imported anywhere in the codebase — leftover scaffolding. Removed it, and trimmed several other unused dependencies (boto3, pandas, numpy, etc.) that were bloating build time for nothing.
2. **Missing Pillow dependency** meant every avatar/post/story upload would throw `ModuleNotFoundError` at request time — the import was there, the package wasn't declared.
3. **Missing WebSocket protocol support** — uvicorn was pinned without the `[standard]` extra, which is what actually provides the `websockets` package needed to upgrade an HTTP connection to a WebSocket. Chat would silently fail to connect without it.
4. **A subtle, genuinely interesting auth bug**: login/refresh cookies were set with `Secure=True` and `SameSite=None`. Browsers refuse to store `Secure` cookies over plain HTTP — which is exactly how the app ran in local dev and in initial production before HTTPS was added. Combined with the frontend never persisting the refresh token, this meant every user got silently logged out roughly 30 minutes after login with no clear error. Fixed by making cookie security environment-driven (`COOKIE_SECURE`, defaults to false, flipped to true only once HTTPS is actually in front of the app) and switching to `SameSite=Lax` (the app never actually needed cross-site cookies — dev is same-site across ports, and prod is same-origin behind Nginx).

---

## License

MIT (or your choice — update this section).
