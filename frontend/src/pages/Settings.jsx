import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { users as usersApi, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Avatar from "@/components/Avatar";
import { toast } from "sonner";
import { Camera } from "lucide-react";

export default function Settings() {
  const { user, setUser, refresh } = useAuth();
  const nav = useNavigate();
  const fileRef = useRef(null);
  const [form, setForm] = useState({ display_name: "", bio: "", username: "" });
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  useEffect(() => {
    if (user && user.username) {
      setForm({
        display_name: user.display_name || "",
        bio: user.bio || "",
        username: user.username || "",
      });
    }
  }, [user]);

  if (!user || user === false) return null;

  const on = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await usersApi.updateMe({
        display_name: form.display_name.trim(),
        bio: form.bio.trim(),
        username: form.username.trim().toLowerCase(),
      });
      setUser((u) => ({ ...u, ...updated }));
      toast.success("Profile updated");
      await refresh();
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (f) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      toast.error("Only image files are allowed");
      return;
    }
    setAvatarBusy(true);
    try {
      const { avatar_url } = await usersApi.uploadAvatar(f);
      setUser((u) => ({ ...u, avatar_url }));
      toast.success("Avatar updated");
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setAvatarBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 md:py-10">
      <div className="border-b border-border pb-4 mb-6 flex items-baseline justify-between">
        <div>
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            //// settings
          </div>
          <h1 className="font-heading text-3xl md:text-5xl font-black tracking-tighter uppercase mt-1">
            Your file
          </h1>
        </div>
        <button
          onClick={() => nav(`/u/${user.username}`)}
          className="font-mono text-[10px] tracking-widest uppercase hover:text-accent"
        >
          View profile →
        </button>
      </div>

      {/* Avatar row */}
      <div className="border border-border p-6 flex items-center gap-6 mb-6">
        <div className="relative">
          <Avatar user={user} size={96} testId="settings-avatar" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            data-testid="settings-avatar-btn"
            className="absolute -bottom-2 -right-2 p-2 bg-foreground text-background border border-foreground hover:bg-accent hover:text-accent-foreground transition-colors duration-75"
            aria-label="Change avatar"
            disabled={avatarBusy}
          >
            <Camera size={16} strokeWidth={2} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            data-testid="settings-avatar-input"
            onChange={(e) => uploadAvatar(e.target.files?.[0])}
          />
        </div>
        <div className="min-w-0">
          <div className="font-heading text-2xl font-black tracking-tighter uppercase truncate">
            {user.display_name || user.username}
          </div>
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mt-1">
            @{user.username} · {user.email}
          </div>
          <div className="mt-2 font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            {avatarBusy ? "Uploading…" : "Square crop · JPG · 512×512"}
          </div>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={save} className="border border-border p-6 space-y-5">
        <div>
          <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">Username</label>
          <input
            data-testid="settings-username"
            required
            minLength={3}
            maxLength={30}
            value={form.username}
            onChange={on("username")}
            className="input-brut font-mono"
          />
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mt-2">
            lowercase · a-z 0-9 _ · 3-30 chars
          </div>
        </div>
        <div>
          <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">Display name</label>
          <input
            data-testid="settings-display-name"
            maxLength={50}
            value={form.display_name}
            onChange={on("display_name")}
            className="input-brut"
          />
        </div>
        <div>
          <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">
            Bio ({(form.bio || "").length}/160)
          </label>
          <textarea
            data-testid="settings-bio"
            rows={3}
            maxLength={160}
            value={form.bio}
            onChange={on("bio")}
            className="input-brut resize-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            data-testid="settings-save"
            disabled={busy}
            className="btn-brut"
          >
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
