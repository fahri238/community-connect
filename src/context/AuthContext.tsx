import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { auth, usersApi } from "@/services/api";
import type { UserDoc } from "@/data/mockDb";

interface AuthCtx {
  user: UserDoc | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => void;
}

const Ctx = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    const payload = auth.me();
    setUser(payload ? usersApi.get(payload.sub) ?? null : null);
  }, []);

  useEffect(() => {
    refresh();
    setLoading(false);
    const handler = () => refresh();
    window.addEventListener("auth:refresh", handler);
    return () => window.removeEventListener("auth:refresh", handler);
  }, [refresh]);

  const value = useMemo<AuthCtx>(() => ({
    user,
    loading,
    login: async (email, password) => {
      await auth.login(email, password);
      refresh();
    },
    register: async (username, email, password) => {
      await auth.register(username, email, password);
      refresh();
    },
    logout: () => {
      auth.logout();
      setUser(null);
    },
    refresh,
  }), [user, loading, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
