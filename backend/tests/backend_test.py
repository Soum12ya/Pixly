"""Pixly backend API tests."""
import io
import os
import time
import uuid
import pytest
import requests
from PIL import Image

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/") or \
    open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()
API = f"{BASE_URL}/api"

ADMIN = {"email": "admin@pixly.app", "password": "Admin@123"}


def _img_bytes(color=(255, 0, 0), size=(400, 400)):
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="JPEG")
    buf.seek(0)
    return buf


@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json=ADMIN)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "access_token" in data
    assert data["user"]["email"] == ADMIN["email"]
    return data["access_token"]


@pytest.fixture(scope="session")
def user_a():
    uname = f"testa_{uuid.uuid4().hex[:8]}"
    r = requests.post(f"{API}/auth/register", json={
        "username": uname,
        "email": f"{uname}@t.com",
        "password": "Password@123",
        "display_name": "User A",
    })
    assert r.status_code in (200, 201), r.text
    d = r.json()
    return {"token": d["access_token"], "username": uname, "user": d["user"]}


@pytest.fixture(scope="session")
def user_b():
    uname = f"testb_{uuid.uuid4().hex[:8]}"
    r = requests.post(f"{API}/auth/register", json={
        "username": uname,
        "email": f"{uname}@t.com",
        "password": "Password@123",
        "display_name": "User B",
    })
    assert r.status_code in (200, 201), r.text
    d = r.json()
    return {"token": d["access_token"], "username": uname, "user": d["user"]}


def H(token):
    return {"Authorization": f"Bearer {token}"}


# ---------- AUTH ----------
class TestAuth:
    def test_login_admin(self, admin_token):
        assert admin_token

    def test_me_requires_auth(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_with_token(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers=H(admin_token))
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN["email"]

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN["email"], "password": "wrong"})
        assert r.status_code in (400, 401, 403)

    def test_register_duplicate(self, user_a):
        r = requests.post(f"{API}/auth/register", json={
            "username": user_a["username"],
            "email": f"{user_a['username']}@t.com",
            "password": "Password@123",
        })
        assert r.status_code in (400, 409)

    def test_logout(self, admin_token):
        r = requests.post(f"{API}/auth/logout", headers=H(admin_token))
        assert r.status_code in (200, 204)


# ---------- USERS ----------
class TestUsers:
    def test_get_public_profile(self, user_a):
        r = requests.get(f"{API}/users/{user_a['username']}")
        assert r.status_code == 200
        d = r.json()
        for k in ("followers_count", "following_count", "posts_count", "is_me"):
            assert k in d, f"missing {k}"
        assert d["is_me"] is False
        assert d.get("is_following") in (None, False)

    def test_get_profile_authed_is_me(self, user_a):
        r = requests.get(f"{API}/users/{user_a['username']}", headers=H(user_a["token"]))
        assert r.status_code == 200
        assert r.json()["is_me"] is True

    def test_get_profile_404(self):
        r = requests.get(f"{API}/users/nonexistent_{uuid.uuid4().hex[:6]}")
        assert r.status_code == 404

    def test_patch_me(self, user_a):
        r = requests.patch(f"{API}/users/me", headers=H(user_a["token"]),
                           json={"display_name": "New Name A", "bio": "hello"})
        assert r.status_code == 200
        d = r.json()
        assert d["display_name"] == "New Name A"
        assert d["bio"] == "hello"

    def test_patch_username_conflict(self, user_a, user_b):
        r = requests.patch(f"{API}/users/me", headers=H(user_a["token"]),
                           json={"username": user_b["username"]})
        assert r.status_code == 409

    def test_avatar_upload(self, user_a):
        files = {"file": ("a.jpg", _img_bytes(), "image/jpeg")}
        r = requests.post(f"{API}/users/me/avatar", headers=H(user_a["token"]), files=files)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("avatar_url", "").startswith("/api/uploads/avatars/")
        # Fetch static
        r2 = requests.get(f"{BASE_URL}{d['avatar_url']}")
        assert r2.status_code == 200
        assert r2.headers.get("content-type", "").startswith("image/")


# ---------- POSTS ----------
class TestPosts:
    def test_create_post_and_thumbnail(self, user_a):
        files = {"image": ("p.jpg", _img_bytes(color=(0, 128, 255)), "image/jpeg")}
        r = requests.post(f"{API}/posts", headers=H(user_a["token"]),
                          files=files, data={"caption": "hello world"})
        assert r.status_code in (200, 201), r.text
        post = r.json()
        assert post["caption"] == "hello world"
        assert "id" in post
        assert post.get("author", {}).get("username") == user_a["username"]
        post_id = post["id"]

        # Get single post
        r2 = requests.get(f"{API}/posts/{post_id}")
        assert r2.status_code == 200

        # Wait for thumbnail
        thumb_url = None
        for _ in range(12):
            time.sleep(1)
            rr = requests.get(f"{API}/posts/{post_id}")
            if rr.json().get("thumb_url"):
                thumb_url = rr.json()["thumb_url"]
                break
        assert thumb_url, "Thumbnail not generated within 12s"
        assert thumb_url.startswith("/api/uploads/posts/thumbs/")
        rt = requests.get(f"{BASE_URL}{thumb_url}")
        assert rt.status_code == 200

        pytest.post_id_a = post_id

    def test_user_posts_grid(self, user_a):
        r = requests.get(f"{API}/users/{user_a['username']}/posts")
        assert r.status_code == 200
        d = r.json()
        # Could be list or paginated dict
        items = d if isinstance(d, list) else d.get("items", d.get("posts", []))
        assert len(items) >= 1

    def test_explore(self):
        r = requests.get(f"{API}/explore")
        assert r.status_code == 200
        d = r.json()
        items = d if isinstance(d, list) else d.get("items", d.get("posts", []))
        assert isinstance(items, list)

    def test_feed_requires_auth(self):
        r = requests.get(f"{API}/feed")
        assert r.status_code == 401

    def test_feed_authed(self, user_a):
        r = requests.get(f"{API}/feed", headers=H(user_a["token"]))
        assert r.status_code == 200


# ---------- FOLLOWS ----------
class TestFollows:
    def test_follow_self_400(self, user_a):
        r = requests.post(f"{API}/users/{user_a['username']}/follow", headers=H(user_a["token"]))
        assert r.status_code == 400

    def test_follow_not_found(self, user_a):
        r = requests.post(f"{API}/users/nonexistent_{uuid.uuid4().hex[:6]}/follow",
                          headers=H(user_a["token"]))
        assert r.status_code == 404

    def test_follow_and_dupe(self, user_a, user_b):
        r = requests.post(f"{API}/users/{user_b['username']}/follow", headers=H(user_a["token"]))
        assert r.status_code in (200, 201), r.text
        # Dupe
        r2 = requests.post(f"{API}/users/{user_b['username']}/follow", headers=H(user_a["token"]))
        assert r2.status_code == 409

        # followers count updated
        prof = requests.get(f"{API}/users/{user_b['username']}", headers=H(user_a["token"])).json()
        assert prof["followers_count"] >= 1
        assert prof["is_following"] is True

    def test_followers_and_following_lists(self, user_a, user_b):
        r = requests.get(f"{API}/users/{user_b['username']}/followers", headers=H(user_a["token"]))
        assert r.status_code == 200
        d = r.json()
        items = d if isinstance(d, list) else d.get("users", d.get("items", []))
        usernames = [u.get("username") for u in items]
        assert user_a["username"] in usernames

        r2 = requests.get(f"{API}/users/{user_a['username']}/following", headers=H(user_a["token"]))
        assert r2.status_code == 200
        d2 = r2.json()
        items2 = d2 if isinstance(d2, list) else d2.get("users", d2.get("items", []))
        assert user_b["username"] in [u.get("username") for u in items2]

    def test_unfollow_and_404(self, user_a, user_b):
        r = requests.delete(f"{API}/users/{user_b['username']}/follow", headers=H(user_a["token"]))
        assert r.status_code in (200, 204)
        # unfollow again → 404
        r2 = requests.delete(f"{API}/users/{user_b['username']}/follow", headers=H(user_a["token"]))
        assert r2.status_code == 404
