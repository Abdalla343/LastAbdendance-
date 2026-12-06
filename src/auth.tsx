import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, api, clearToken, getToken, post, setToken, setUnauthorizedHandler } from "./api";
import { clearOfflineSession, validOfflineSession } from "./offline/session";
import type { User } from "./types";

interface AuthState { user: User | null; loading: boolean; login(u: string, p: string): Promise<void>; logout(): void }
const Ctx = createContext<AuthState>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const logout = useCallback(() => { clearToken(); clearOfflineSession(); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    const token = getToken();
    let live = true;
    async function restore() {
      if (!token) { if (live) setLoading(false); return; }
      try {
        if (!navigator.onLine) throw new ApiError(0, null);
        const r = await api<{ user: User }>("/api/auth/me", { signal: AbortSignal.timeout(6000) });
        if (live && token === getToken()) setUser(r.user);
      } catch (e) {
        if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) {
          const session = await validOfflineSession(token);
          if (live && session && token === getToken()) setUser(session.user);
        }
      } finally { if (live) setLoading(false); }
    }
    void restore();
    const onStorage = (event: StorageEvent) => {
      if (event.key === "att.token" && event.newValue !== event.oldValue) location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => { live = false; window.removeEventListener("storage", onStorage); };
  }, [logout]);

  const login = useCallback(async (username: string, password: string) => {
    const r = await post<{ token: string; user: User }>("/api/auth/login", { username, password });
    setToken(r.token); setUser(r.user);
  }, []);
  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
