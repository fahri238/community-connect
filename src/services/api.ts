// Mock REST API mimicking Express controllers.
// In production these would hit /api/auth, /api/rooms, /api/messages, etc.

import { db, id, seed, type ModerationAction, type Role, type UserDoc, type RoomDoc, type MessageDoc, type ReportDoc } from "@/data/mockDb";
import { sign, verify } from "./jwt";

seed();

const TOKEN_KEY = "auth.token";

export const auth = {
  register: async (username: string, email: string, password: string) => {
    if (db.users.findByEmail(email)) throw new Error("Email already registered");
    if (password.length < 6) throw new Error("Password must be at least 6 characters");
    const user: UserDoc = {
      _id: id("user"),
      username, email, password,
      role: "user",
      avatar: username.slice(0, 1).toUpperCase(),
      isOnline: true,
      createdAt: new Date().toISOString(),
    };
    db.users.insert(user);
    // Auto-join general
    const general = db.rooms.all().find((r) => r.roomName === "general");
    if (general) db.members.join(general._id, user._id);
    return auth.issue(user);
  },
  login: async (email: string, password: string) => {
    const u = db.users.findByEmail(email);
    if (!u || u.password !== password) throw new Error("Invalid credentials");
    if (u.bannedUntil && u.bannedUntil > Date.now()) {
      throw new Error(`Account suspended until ${new Date(u.bannedUntil).toLocaleString()}`);
    }
    db.users.update(u._id, { isOnline: true });
    return auth.issue({ ...u, isOnline: true });
  },
  logout: () => {
    const me = auth.me();
    if (me) db.users.update(me.sub, { isOnline: false });
    localStorage.removeItem(TOKEN_KEY);
  },
  issue: (u: UserDoc) => {
    const token = sign({ sub: u._id, username: u.username, role: u.role });
    localStorage.setItem(TOKEN_KEY, token);
    return { token, user: u };
  },
  me: () => {
    const t = localStorage.getItem(TOKEN_KEY);
    return t ? verify(t) : null;
  },
  token: () => localStorage.getItem(TOKEN_KEY),
};

export const usersApi = {
  list: () => db.users.all(),
  online: () => db.users.all().filter((u) => u.isOnline),
  get: (id: string) => db.users.findById(id),
  update: (id: string, patch: Partial<UserDoc>) => db.users.update(id, patch),
  remove: (id: string) => {
    db.members.removeUser(id);
    db.users.remove(id);
  },
  setRole: (id: string, role: Role) => db.users.update(id, { role }),
  mute: (id: string, roomId: string, minutes: number) => {
    const u = db.users.findById(id);
    if (!u) return;
    const next = { ...(u.roomMutes ?? {}), [roomId]: Date.now() + minutes * 60 * 1000 };
    db.users.update(id, { roomMutes: next });
  },
  unmute: (id: string, roomId: string) => {
    const u = db.users.findById(id);
    if (!u) return;
    const next = { ...(u.roomMutes ?? {}) };
    delete next[roomId];
    db.users.update(id, { roomMutes: next });
  },
  isMutedInRoom: (user: UserDoc | null | undefined, roomId: string) => {
    if (!user?.roomMutes) return false;
    const until = user.roomMutes[roomId];
    return !!until && until > Date.now();
  },
  ban: (id: string, hours: number) =>
    db.users.update(id, { bannedUntil: Date.now() + hours * 60 * 60 * 1000, isOnline: false }),
  unban: (id: string) => db.users.update(id, { bannedUntil: null }),
  search: (q: string) => {
    const s = q.toLowerCase().trim();
    if (!s) return db.users.all();
    return db.users.all().filter((u) => u.username.toLowerCase().includes(s) || u.email.toLowerCase().includes(s));
  },
};

export const roomsApi = {
  list: () => db.rooms.all(),
  get: (id: string) => db.rooms.findById(id),
  create: (roomName: string, description: string, createdBy: string) => {
    const room: RoomDoc = { _id: id("room"), roomName, description, createdBy, createdAt: new Date().toISOString() };
    db.rooms.insert(room);
    db.members.join(room._id, createdBy);
    return room;
  },
  remove: (id: string) => {
    db.members.removeRoom(id);
    db.rooms.remove(id);
  },
  update: (id: string, patch: Partial<RoomDoc>) => db.rooms.update(id, patch),
  members: (roomId: string) => {
    const ids = db.members.byRoom(roomId).map((m) => m.userId);
    return db.users.all().filter((u) => ids.includes(u._id));
  },
  isMember: (roomId: string, userId: string) =>
    db.members.byRoom(roomId).some((m) => m.userId === userId),
  forUser: (userId: string) => {
    const ids = db.members.byUser(userId).map((m) => m.roomId);
    return db.rooms.all().filter((r) => ids.includes(r._id));
  },
  available: (userId: string) => {
    const joined = new Set(db.members.byUser(userId).map((m) => m.roomId));
    return db.rooms.all().filter((r) => !joined.has(r._id));
  },
  search: (q: string) => {
    const s = q.toLowerCase().trim();
    if (!s) return db.rooms.all();
    return db.rooms.all().filter((r) => r.roomName.toLowerCase().includes(s) || r.description.toLowerCase().includes(s));
  },
  join: (roomId: string, userId: string) => db.members.join(roomId, userId),
  leave: (roomId: string, userId: string) => db.members.leave(roomId, userId),
};

export const messagesApi = {
  byRoom: (roomId: string) => db.messages.byRoom(roomId),
  get: (mid: string) => db.messages.all().find((m) => m._id === mid),
  search: (roomId: string, q: string) => {
    const s = q.toLowerCase().trim();
    if (!s) return db.messages.byRoom(roomId);
    return db.messages.byRoom(roomId).filter((m) => !m.deleted && m.message.toLowerCase().includes(s));
  },
  send: (roomId: string, senderId: string, message: string) => {
    const m: MessageDoc = {
      _id: id("msg"), roomId, senderId, message, messageType: "text",
      createdAt: new Date().toISOString(), deleted: false,
    };
    db.messages.insert(m);
    return m;
  },
  remove: (id: string) => db.messages.softDelete(id),
  recentForUser: (userId: string, limit = 10) => {
    const roomIds = db.members.byUser(userId).map((m) => m.roomId);
    return db.messages.all()
      .filter((m) => roomIds.includes(m.roomId) && !m.deleted)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },
  total: () => db.messages.all().length,
};

export const modApi = {
  log: (moderatorId: string, actionType: ModerationAction, opts: { targetUserId?: string; roomId?: string; reason?: string } = {}) =>
    db.logs.insert({
      _id: id("log"),
      moderatorId,
      targetUserId: opts.targetUserId ?? null,
      roomId: opts.roomId ?? null,
      actionType,
      reason: opts.reason ?? "",
      createdAt: new Date().toISOString(),
    }),
  logs: () => db.logs.all(),
  removeLog: (id: string) => db.logs.save(db.logs.all().filter((l) => l._id !== id)),
};

export const reportsApi = {
  list: () => db.reports.all(),
  open: () => db.reports.open(),
  create: (messageId: string, roomId: string, reportedBy: string, reportedUserId: string, reason: string) => {
    const r: ReportDoc = {
      _id: id("rep"), messageId, roomId, reportedBy, reportedUserId, reason,
      status: "open", createdAt: new Date().toISOString(),
    };
    db.reports.insert(r);
    return r;
  },
  resolve: (id: string, moderatorId: string, dismiss = false) => {
    db.reports.update(id, {
      status: dismiss ? "dismissed" : "resolved",
      resolvedBy: moderatorId,
      resolvedAt: new Date().toISOString(),
    });
  },
};
