import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { auth, usersApi } from "@/services/api";
import type { UserDoc } from "@/data/mockDb";
import { refreshSocket } from "@/socket/socket";

interface AuthCtx {
  user: UserDoc | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const payload = auth.me();
    if (!payload) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const fullUser = await usersApi.get(payload.sub);
      setUser(fullUser ?? null);
    } catch (err) {
      console.error("Auth refresh error:", err);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh().then(() => {
      refreshSocket();
    });
    const handler = () => {
      refresh().then(() => {
        refreshSocket();
      });
    };
    window.addEventListener("auth:refresh", handler);
    return () => window.removeEventListener("auth:refresh", handler);
  }, [refresh]);

  const value = useMemo<AuthCtx>(() => ({
    user,
    loading,
    login: async (email, password) => {
      setLoading(true);
      await auth.login(email, password);
      await refresh();
      refreshSocket();
    },
    register: async (username, email, password) => {
      setLoading(true);
      await auth.register(username, email, password);
      await refresh();
      refreshSocket();
    },
    logout: () => {
      auth.logout();
      setUser(null);
      refreshSocket();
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
