import { Link, NavLink, useNavigate } from "react-router-dom";
import { Home, PlusSquare, Compass, LogOut, Settings, Moon, Sun, MessageCircle, Film } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import Avatar from "@/components/Avatar";
import { useEffect, useState } from "react";

export default function Nav() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("pixly_theme");
    const isDark = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", isDark);
    setDark(isDark);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("pixly_theme", next ? "dark" : "light");
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const activeCls = ({ isActive }) =>
    `flex items-center gap-3 px-4 py-3 border border-transparent hover:border-foreground transition-colors duration-75 font-mono uppercase text-xs tracking-widest ${
      isActive ? "bg-foreground text-background" : "text-foreground"
    }`;

  // --- Desktop sidebar ---
  const DesktopNav = (
    <aside
      data-testid="nav-sidebar"
      className="hidden md:flex fixed inset-y-0 left-0 w-64 flex-col border-r border-border bg-background z-40"
    >
      <div className="p-6 border-b border-border">
        <Link
          to="/"
          data-testid="nav-logo"
          className="block font-heading text-4xl font-black tracking-tighter uppercase leading-none"
        >
          Pixly<span className="text-accent">.</span>
        </Link>
        <div className="mt-1 font-mono text-[10px] tracking-widest uppercase text-muted-foreground">
          contact sheet / vol 01
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        <NavLink to="/" data-testid="nav-home" className={activeCls} end>
          <Home size={18} strokeWidth={1.75} /> Home
        </NavLink>
        <NavLink to="/explore" data-testid="nav-explore" className={activeCls}>
          <Compass size={18} strokeWidth={1.75} /> Explore
        </NavLink>
        <NavLink to="/create" data-testid="nav-create" className={activeCls}>
          <PlusSquare size={18} strokeWidth={1.75} /> Create post
        </NavLink>
        <NavLink to="/stories/new" data-testid="nav-story" className={activeCls}>
          <Film size={18} strokeWidth={1.75} /> Add story
        </NavLink>
        <NavLink to="/chat" data-testid="nav-chat" className={activeCls}>
          <MessageCircle size={18} strokeWidth={1.75} /> Messages
        </NavLink>
        {user && user.username && (
          <NavLink
            to={`/u/${user.username}`}
            data-testid="nav-profile"
            className={activeCls}
          >
            <Avatar user={user} size={18} className="!border-0" /> Profile
          </NavLink>
        )}
        <NavLink to="/settings" data-testid="nav-settings" className={activeCls}>
          <Settings size={18} strokeWidth={1.75} /> Settings
        </NavLink>
      </nav>
      <div className="p-3 border-t border-border space-y-1">
        <button
          onClick={toggleTheme}
          data-testid="nav-theme-toggle"
          className="w-full flex items-center gap-3 px-4 py-3 border border-transparent hover:border-foreground transition-colors duration-75 font-mono uppercase text-xs tracking-widest"
        >
          {dark ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
          {dark ? "Light" : "Dark"} mode
        </button>
        {user && user.username ? (
          <button
            onClick={handleLogout}
            data-testid="nav-logout"
            className="w-full flex items-center gap-3 px-4 py-3 border border-transparent hover:border-accent hover:text-accent transition-colors duration-75 font-mono uppercase text-xs tracking-widest"
          >
            <LogOut size={18} strokeWidth={1.75} /> Sign out
          </button>
        ) : (
          <Link
            to="/login"
            data-testid="nav-login"
            className="w-full flex items-center gap-3 px-4 py-3 border border-foreground bg-foreground text-background font-mono uppercase text-xs tracking-widest"
          >
            Sign in
          </Link>
        )}
      </div>
    </aside>
  );

  // --- Mobile top bar ---
  const MobileTop = (
    <header
      data-testid="nav-mobile-top"
      className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 h-14 border-b border-border bg-background"
    >
      <Link to="/" className="font-heading text-2xl font-black tracking-tighter uppercase">
        Pixly<span className="text-accent">.</span>
      </Link>
      <div className="flex items-center gap-2">
        <button onClick={toggleTheme} data-testid="nav-theme-toggle-mobile" className="p-2 border border-border">
          {dark ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
        </button>
        {user && user.username ? (
          <Link to={`/u/${user.username}`} data-testid="nav-profile-mobile">
            <Avatar user={user} size={32} />
          </Link>
        ) : (
          <Link to="/login" className="px-3 py-2 border border-foreground bg-foreground text-background font-mono uppercase text-[10px] tracking-widest">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );

  // --- Mobile bottom tabs ---
  const MobileBottom = user && user.username && (
    <nav
      data-testid="nav-mobile-bottom"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-border bg-background"
    >
      <NavLink to="/" end className={({ isActive }) => `flex items-center justify-center py-3 ${isActive ? "text-accent" : ""}`}>
        <Home size={22} strokeWidth={1.75} />
      </NavLink>
      <NavLink to="/explore" className={({ isActive }) => `flex items-center justify-center py-3 ${isActive ? "text-accent" : ""}`}>
        <Compass size={22} strokeWidth={1.75} />
      </NavLink>
      <NavLink to="/create" className={({ isActive }) => `flex items-center justify-center py-3 ${isActive ? "text-accent" : ""}`}>
        <PlusSquare size={22} strokeWidth={1.75} />
      </NavLink>
      <NavLink to="/chat" className={({ isActive }) => `flex items-center justify-center py-3 ${isActive ? "text-accent" : ""}`}>
        <MessageCircle size={22} strokeWidth={1.75} />
      </NavLink>
      <NavLink to="/settings" className={({ isActive }) => `flex items-center justify-center py-3 ${isActive ? "text-accent" : ""}`}>
        <Settings size={22} strokeWidth={1.75} />
      </NavLink>
    </nav>
  );

  return (
    <>
      {DesktopNav}
      {MobileTop}
      {MobileBottom}
    </>
  );
}
