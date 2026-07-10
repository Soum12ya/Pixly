import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { auth, formatApiError } from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // null = loading, false = signed out, object = user
  const [user, setUser] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const me = await auth.me();
      setUser(me);
      return me;
    } catch {
      setUser(false);
      return false;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = async (email, password) => {
    try {
      const data = await auth.login(email, password);
      if (data.access_token) localStorage.setItem("pixly_token", data.access_token);
      if (data.refresh_token) localStorage.setItem("pixly_refresh_token", data.refresh_token);
      setUser(data.user);
      return { ok: true, user: data.user };
    } catch (e) {
      return { ok: false, error: formatApiError(e) };
    }
  };

  const register = async (payload) => {
    try {
      const data = await auth.register(payload);
      if (data.access_token) localStorage.setItem("pixly_token", data.access_token);
      if (data.refresh_token) localStorage.setItem("pixly_refresh_token", data.refresh_token);
      setUser(data.user);
      return { ok: true, user: data.user };
    } catch (e) {
      return { ok: false, error: formatApiError(e) };
    }
  };

  const logout = async () => {
    try {
      await auth.logout();
    } catch {}
    localStorage.removeItem("pixly_token");
    localStorage.removeItem("pixly_refresh_token");
    setUser(false);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, refresh, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
