import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({
    email: "",
    username: "",
    display_name: "",
    password: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const on = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const payload = {
      email: form.email.trim().toLowerCase(),
      password: form.password,
      username: form.username.trim().toLowerCase(),
      display_name: form.display_name.trim() || undefined,
    };
    const res = await register(payload);
    setBusy(false);
    if (res.ok) {
      toast.success(`welcome to Pixly, ${res.user.username}`);
      nav("/", { replace: true });
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        <Link to="/" className="inline-block mb-8 font-heading text-4xl font-black tracking-tighter uppercase">
          Pixly<span className="text-accent">.</span>
        </Link>
        <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mb-2">
          02 · New submission
        </div>
        <h2 className="font-heading text-4xl font-black tracking-tighter uppercase leading-tight mb-10">
          Claim your frame.
        </h2>

        <form onSubmit={submit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">Username</label>
              <input
                data-testid="register-username"
                required
                minLength={3}
                maxLength={30}
                value={form.username}
                onChange={on("username")}
                className="input-brut"
                placeholder="lowercase_only"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">Display name</label>
              <input
                data-testid="register-display-name"
                value={form.display_name}
                onChange={on("display_name")}
                className="input-brut"
                placeholder="Optional"
              />
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">Email</label>
            <input
              data-testid="register-email"
              type="email"
              required
              value={form.email}
              onChange={on("email")}
              className="input-brut"
              placeholder="you@pixly.app"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">Password</label>
            <input
              data-testid="register-password"
              type="password"
              required
              minLength={6}
              value={form.password}
              onChange={on("password")}
              className="input-brut"
              placeholder="min 6 chars"
            />
          </div>

          {error && (
            <div
              data-testid="register-error"
              className="border border-accent bg-accent/10 text-accent font-mono text-xs uppercase tracking-widest px-3 py-2"
            >
              {error}
            </div>
          )}
          <button
            type="submit"
            data-testid="register-submit"
            disabled={busy}
            className="btn-brut w-full"
          >
            {busy ? "Enlisting…" : "Create account →"}
          </button>
        </form>

        <div className="mt-8 font-mono text-xs tracking-wide uppercase text-muted-foreground">
          Already onboard?{" "}
          <Link to="/login" data-testid="link-to-login" className="text-foreground underline underline-offset-4 hover:text-accent">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
