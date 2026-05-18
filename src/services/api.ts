// REST API — connects to the real Express backend.
// Function signatures are PRESERVED from the mock version so UI components don't break.

import type { ModerationAction, Role, UserDoc, RoomDoc, MessageDoc, ReportDoc, ModerationLogDoc } from "@/data/mockDb";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3001/api";

// ─── Token management ───────────────────────────────────────
const TOKEN_KEY = "auth.token";
const REFRESH_KEY = "auth.refreshToken";

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
function setTokens(access: string, refresh: string) {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}
function clearTokens() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

// ─── Fetch wrapper with auto-auth header + token refresh ────
async function apiFetch<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as Record<string, string> ?? {}),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res = await fetch(`${API_BASE}${path}`, { ...opts, headers });

  // Auto-refresh on 401
  if (res.status === 401 && localStorage.getItem(REFRESH_KEY)) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      headers["Authorization"] = `Bearer ${getToken()}`;
      res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }

  return res.json();
}

async function tryRefresh(): Promise<boolean> {
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      clearTokens();
      return false;
    }
    const data = await res.json();
    setTokens(data.token, data.refreshToken);
    return true;
  } catch {
    clearTokens();
    return false;
  }
}

// ─── Auth API ───────────────────────────────────────────────
export const auth = {
  register: async (username: string, email: string, password: string) => {
    const data = await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, email, password }),
    });
    setTokens(data.token, data.refreshToken);
    return { token: data.token, user: data.user };
  },

  login: async (email: string, password: string) => {
    const data = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setTokens(data.token, data.refreshToken);
    return { token: data.token, user: data.user };
  },

  logout: async () => {
    try {
      const refreshToken = localStorage.getItem(REFRESH_KEY);
      await apiFetch("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Best effort
    }
    clearTokens();
  },

  me: () => {
    // Synchronous check — decode token payload locally for quick check
    const token = getToken();
    if (!token) return null;
    try {
      const [, body] = token.split(".");
      const pad = body.length % 4 === 0 ? "" : "=".repeat(4 - (body.length % 4));
      const payload = JSON.parse(
        decodeURIComponent(escape(atob((body + pad).replace(/-/g, "+").replace(/_/g, "/"))))
      );
      if (payload.exp * 1000 < Date.now()) return null;
      return payload;
    } catch {
      return null;
    }
  },

  meAsync: async (): Promise<UserDoc | null> => {
    try {
      const data = await apiFetch("/auth/me");
      return data.user;
    } catch {
      return null;
    }
  },

  token: () => getToken(),
};

// ─── Users API ──────────────────────────────────────────────
export const usersApi = {
  list: async (): Promise<UserDoc[]> => apiFetch("/users"),
  online: async (): Promise<UserDoc[]> => apiFetch("/users/online"),
  get: async (id: string): Promise<UserDoc | undefined> => {
    try {
      return await apiFetch(`/users/${id}`);
    } catch {
      return undefined;
    }
  },
  update: async (id: string, patch: Partial<UserDoc>): Promise<UserDoc | undefined> => {
    return apiFetch(`/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },
  remove: async (id: string): Promise<void> => {
    await apiFetch(`/users/${id}`, { method: "DELETE" });
  },
  setRole: async (id: string, role: Role): Promise<UserDoc | undefined> => {
    return apiFetch(`/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
  },
  mute: async (id: string, roomId: string, minutes: number): Promise<void> => {
    await apiFetch(`/users/${id}/mute`, {
      method: "POST",
      body: JSON.stringify({ roomId, minutes }),
    });
  },
  unmute: async (id: string, roomId: string): Promise<void> => {
    await apiFetch(`/users/${id}/mute`, {
      method: "POST",
      body: JSON.stringify({ roomId, minutes: 0 }),
    });
  },
  isMutedInRoom: (user: UserDoc | null | undefined, roomId: string): boolean => {
    if (!user?.roomMutes) return false;
    const until = user.roomMutes[roomId];
    return !!until && until > Date.now();
  },
  ban: async (id: string, hours: number): Promise<void> => {
    await apiFetch(`/users/${id}/ban`, {
      method: "POST",
      body: JSON.stringify({ hours }),
    });
  },
  unban: async (id: string): Promise<void> => {
    await apiFetch(`/users/${id}/ban`, {
      method: "POST",
      body: JSON.stringify({ hours: 0 }),
    });
  },
  search: async (q: string): Promise<UserDoc[]> =>
    apiFetch(`/users/search?q=${encodeURIComponent(q)}`),
};

// ─── Rooms API ──────────────────────────────────────────────
export const roomsApi = {
  list: async (): Promise<RoomDoc[]> => apiFetch("/rooms"),
  get: async (id: string): Promise<RoomDoc | undefined> => {
    try {
      return await apiFetch(`/rooms/${id}`);
    } catch {
      return undefined;
    }
  },
  create: async (roomName: string, description: string, createdBy: string): Promise<RoomDoc> => {
    return apiFetch("/rooms", {
      method: "POST",
      body: JSON.stringify({ roomName, description }),
    });
  },
  remove: async (id: string): Promise<void> => {
    await apiFetch(`/rooms/${id}`, { method: "DELETE" });
  },
  update: async (id: string, patch: Partial<RoomDoc>): Promise<RoomDoc | undefined> => {
    return apiFetch(`/rooms/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },
  members: async (roomId: string): Promise<UserDoc[]> =>
    apiFetch(`/rooms/${roomId}/members`),
  isMember: async (roomId: string, userId: string): Promise<boolean> => {
    const data = await apiFetch(`/rooms/${roomId}/is-member/${userId}`);
    return data.isMember;
  },
  forUser: async (userId: string): Promise<RoomDoc[]> =>
    apiFetch(`/rooms/for-user/${userId}`),
  available: async (userId: string): Promise<RoomDoc[]> =>
    apiFetch(`/rooms/available/${userId}`),
  search: async (q: string): Promise<RoomDoc[]> =>
    apiFetch(`/rooms/search?q=${encodeURIComponent(q)}`),
  join: async (roomId: string, userId: string): Promise<void> => {
    await apiFetch(`/rooms/${roomId}/join`, { method: "POST" });
  },
  leave: async (roomId: string, userId: string): Promise<void> => {
    await apiFetch(`/rooms/${roomId}/leave`, {
      method: "POST",
      body: JSON.stringify({ userId }),
    });
  },
};

// ─── Messages API ───────────────────────────────────────────
export const messagesApi = {
  byRoom: async (roomId: string): Promise<MessageDoc[]> =>
    apiFetch(`/rooms/${roomId}/messages`),
  get: async (mid: string): Promise<MessageDoc | undefined> => {
    try {
      return await apiFetch(`/messages/${mid}`);
    } catch {
      return undefined;
    }
  },
  search: async (roomId: string, q: string): Promise<MessageDoc[]> =>
    apiFetch(`/rooms/${roomId}/messages/search?q=${encodeURIComponent(q)}`),
  send: async (roomId: string, senderId: string, message: string): Promise<MessageDoc> => {
    return apiFetch(`/rooms/${roomId}/messages`, {
      method: "POST",
      body: JSON.stringify({ message }),
    });
  },
  remove: async (id: string): Promise<void> => {
    await apiFetch(`/messages/${id}`, { method: "DELETE" });
  },
  recentForUser: async (userId: string, limit = 10): Promise<MessageDoc[]> =>
    apiFetch(`/messages/recent/${userId}?limit=${limit}`),
  total: async (): Promise<number> => {
    const data = await apiFetch("/messages/total");
    return data.total;
  },
};

// ─── Moderation API ─────────────────────────────────────────
export const modApi = {
  log: async (
    moderatorId: string,
    actionType: ModerationAction,
    opts: { targetUserId?: string; roomId?: string; reason?: string } = {}
  ): Promise<void> => {
    await apiFetch("/moderation-logs", {
      method: "POST",
      body: JSON.stringify({
        actionType,
        targetUserId: opts.targetUserId ?? null,
        roomId: opts.roomId ?? null,
        reason: opts.reason ?? "",
      }),
    });
  },
  logs: async (): Promise<ModerationLogDoc[]> => apiFetch("/moderation-logs"),
  removeLog: async (id: string): Promise<void> => {
    await apiFetch(`/moderation-logs/${id}`, { method: "DELETE" });
  },
};

// ─── Reports API ────────────────────────────────────────────
export const reportsApi = {
  list: async (): Promise<ReportDoc[]> => apiFetch("/reports"),
  open: async (): Promise<ReportDoc[]> => apiFetch("/reports/open"),
  create: async (
    messageId: string,
    roomId: string,
    reportedBy: string,
    reportedUserId: string,
    reason: string
  ): Promise<ReportDoc> => {
    return apiFetch("/reports", {
      method: "POST",
      body: JSON.stringify({ messageId, roomId, reportedUserId, reason }),
    });
  },
  resolve: async (id: string, moderatorId: string, dismiss = false): Promise<void> => {
    await apiFetch(`/reports/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ dismiss }),
    });
  },
};
