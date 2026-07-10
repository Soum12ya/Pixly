import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
export const API = `${BACKEND_URL}/api`;

export const http = axios.create({
  baseURL: API,
  withCredentials: true,
});

http.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("pixly_token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

// Refresh on 401 (once per request)
// IMPORTANT: this must NOT go through the request interceptor above as-is —
// that interceptor stamps every outgoing call with the (expired) access
// token as `Authorization: Bearer`, so a plain http.post("/auth/refresh")
// sends the wrong token and the backend correctly rejects it as
// "Invalid token type". We explicitly attach the refresh token instead.
let refreshing = null;
http.interceptors.response.use(
  (r) => r,
  async (err) => {
    const status = err?.response?.status;
    const original = err?.config;
    if (status === 401 && !original?._retry && original?.url && !original.url.includes("/auth/")) {
      original._retry = true;
      try {
        refreshing =
          refreshing ||
          http
            .post(
              "/auth/refresh",
              {},
              {
                headers: {
                  Authorization: `Bearer ${localStorage.getItem("pixly_refresh_token") || ""}`,
                },
              }
            )
            .finally(() => (refreshing = null));
        const { data } = await refreshing;
        if (data?.access_token) localStorage.setItem("pixly_token", data.access_token);
        return http(original);
      } catch {}
    }
    return Promise.reject(err);
  }
);

export function formatApiError(err) {
  const detail = err?.response?.data?.detail;
  if (!detail) return err?.message || "Something went wrong";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail
      .map((e) => (e && typeof e.msg === "string" ? e.msg : JSON.stringify(e)))
      .filter(Boolean)
      .join(" ");
  if (detail.msg && typeof detail.msg === "string") return detail.msg;
  return String(detail);
}

export function assetUrl(u) {
  if (!u) return null;
  if (u.startsWith("http")) return u;
  return `${BACKEND_URL}${u}`;
}

// ---- Auth ----
export const auth = {
  me: () => http.get("/auth/me").then((r) => r.data),
  login: (email, password) =>
    http.post("/auth/login", { email, password }).then((r) => r.data),
  register: (payload) => http.post("/auth/register", payload).then((r) => r.data),
  logout: () => http.post("/auth/logout").then((r) => r.data),
  refresh: () => http.post("/auth/refresh").then((r) => r.data),
};

// ---- Users ----
export const users = {
  get: (username) => http.get(`/users/${username}`).then((r) => r.data),
  updateMe: (payload) => http.patch("/users/me", payload).then((r) => r.data),
  uploadAvatar: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return http
      .post("/users/me/avatar", fd, { headers: { "Content-Type": "multipart/form-data" } })
      .then((r) => r.data);
  },
  followers: (username) => http.get(`/users/${username}/followers`).then((r) => r.data),
  following: (username) => http.get(`/users/${username}/following`).then((r) => r.data),
};

// ---- Posts ----
export const posts = {
  create: (image, caption) => {
    const fd = new FormData();
    fd.append("image", image);
    fd.append("caption", caption || "");
    return http
      .post("/posts", fd, { headers: { "Content-Type": "multipart/form-data" } })
      .then((r) => r.data);
  },
  get: (id) => http.get(`/posts/${id}`).then((r) => r.data),
  byUser: (username) => http.get(`/users/${username}/posts`).then((r) => r.data),
  feed: () => http.get(`/feed`).then((r) => r.data),
  explore: () => http.get(`/explore`).then((r) => r.data),
};

// ---- Follows ----
export const follows = {
  follow: (username) => http.post(`/users/${username}/follow`).then((r) => r.data),
  unfollow: (username) => http.delete(`/users/${username}/follow`).then((r) => r.data),
};

// ---- Likes ----
export const likes = {
  like: (postId) => http.post(`/posts/${postId}/like`).then((r) => r.data),
  unlike: (postId) => http.delete(`/posts/${postId}/like`).then((r) => r.data),
  list: (postId) => http.get(`/posts/${postId}/likes`).then((r) => r.data),
};

// ---- Comments ----
export const comments = {
  list: (postId) => http.get(`/posts/${postId}/comments`).then((r) => r.data),
  add: (postId, text) =>
    http.post(`/posts/${postId}/comments`, { text }).then((r) => r.data),
  remove: (postId, commentId) =>
    http.delete(`/posts/${postId}/comments/${commentId}`).then((r) => r.data),
};

// ---- Stories ----
export const stories = {
  create: (file, kind, duration) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", kind);
    if (duration != null) fd.append("duration", String(duration));
    return http
      .post("/stories", fd, { headers: { "Content-Type": "multipart/form-data" } })
      .then((r) => r.data);
  },
  feed: () => http.get("/stories/feed").then((r) => r.data),
  ofUser: (username) => http.get(`/stories/user/${username}`).then((r) => r.data),
  remove: (id) => http.delete(`/stories/${id}`).then((r) => r.data),
};

// ---- Chat ----
export const chat = {
  conversations: () => http.get("/chat/conversations").then((r) => r.data),
  start: (username) => http.post("/chat/conversations", { username }).then((r) => r.data),
  messages: (convId) =>
    http.get(`/chat/conversations/${convId}/messages`).then((r) => r.data),
  send: (convId, text) =>
    http.post(`/chat/messages`, { conversation_id: convId, text }).then((r) => r.data),
};

export function chatSocketUrl() {
  const token = localStorage.getItem("pixly_token") || "";
  const base = (BACKEND_URL || window.location.origin).replace(/^http/, "ws");
  return `${base}/api/chat/ws?token=${encodeURIComponent(token)}`;
}
