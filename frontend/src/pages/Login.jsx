import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

const HERO_IMG =
  "https://images.pexels.com/photos/9514677/pexels-photo-9514677.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=1200&w=900";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await login(email.trim(), password);
    setBusy(false);
    if (res.ok) {
      toast.success(`welcome back, ${res.user.username}`);
      nav(loc.state?.from || "/", { replace: true });
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 md:grid-cols-2">
      {/* Left: hero */}
      <div className="relative hidden md:block border-r border-border overflow-hidden">
        <img
          src={HERO_IMG}
          alt="Pixly hero"
          className="absolute inset-0 w-full h-full object-cover grayscale contrast-125"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <div className="relative z-10 h-full flex flex-col justify-between p-10 text-white">
          <div className="font-mono text-xs tracking-widest uppercase opacity-80">
            /////// contact sheet · 01
          </div>
          <div>
            <h1 className="font-heading text-6xl lg:text-7xl font-black tracking-tighter uppercase leading-[0.85]">
              A gallery
              <br />
              for the
              <br />
              <span className="text-accent">unfiltered.</span>
            </h1>
            <p className="mt-6 max-w-md font-sans text-white/80">
              Pixly is a photo-share journal for people who still care about
              composition, grain, and the space between frames.
            </p>
          </div>
          <div className="font-mono text-[10px] tracking-widest uppercase opacity-70">
            Est. MMXXVI · The archive is public.
          </div>
        </div>
      </div>

      {/* Right: form */}
      <div className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-md">
          <Link to="/" className="md:hidden inline-block mb-8 font-heading text-4xl font-black tracking-tighter uppercase">
            Pixly<span className="text-accent">.</span>
          </Link>
          <div className="font-mono text-[10px] tracking-widest uppercase text-muted-foreground mb-2">
            01 · Sign in
          </div>
          <h2 className="font-heading text-4xl font-black tracking-tighter uppercase leading-tight mb-10">
            Return to the frame.
          </h2>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">
                Email
              </label>
              <input
                data-testid="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-brut"
                placeholder="you@pixly.app"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] tracking-widest uppercase mb-2">
                Password
              </label>
              <input
                data-testid="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-brut"
                placeholder="••••••••"
              />
            </div>
            {error && (
              <div
                data-testid="login-error"
                className="border border-accent bg-accent/10 text-accent font-mono text-xs uppercase tracking-widest px-3 py-2"
              >
                {error}
              </div>
            )}
            <button
              type="submit"
              data-testid="login-submit"
              disabled={busy}
              className="btn-brut w-full"
            >
              {busy ? "Signing in…" : "Sign in →"}
            </button>
          </form>

          <div className="mt-8 font-mono text-xs tracking-wide uppercase text-muted-foreground">
            No account?{" "}
            <Link to="/register" data-testid="link-to-register" className="text-foreground underline underline-offset-4 hover:text-accent">
              Enlist here
            </Link>
          </div>
          <div className="mt-4 font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
            demo · admin@pixly.app / Admin@123
          </div>
        </div>
      </div>
    </div>
  );
}
