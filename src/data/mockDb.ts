// Pretend MongoDB collections persisted in localStorage.
// Each function mirrors what a Mongoose model call would do server-side.

export type Role = "user" | "moderator" | "admin";

export interface UserDoc {
  _id: string;
  username: string;
  email: string;
  password: string; // pretend-hashed
  role: Role;
  avatar: string;
  isOnline: boolean;
  roomMutes?: Record<string, number>; // roomId -> mutedUntil timestamp
  bannedUntil?: number | null;
  createdAt: string;
}

export interface ReportDoc {
  _id: string;
  messageId: string;
  roomId: string;
  reportedBy: string;
  reportedUserId: string;
  reason: string;
  status: "open" | "resolved" | "dismissed";
  createdAt: string;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
}

export interface RoomDoc {
  _id: string;
  roomName: string;
  description: string;
  createdBy: string;
  createdAt: string;
}

export interface MessageDoc {
  _id: string;
  roomId: string;
  senderId: string;
  message: string;
  messageType: "text" | "system";
  createdAt: string;
  editedAt?: string | null;
  deleted: boolean;
}

export interface RoomMemberDoc {
  _id: string;
  roomId: string;
  userId: string;
  joinedAt: string;
}

export type ModerationAction =
  | "delete_message" | "mute" | "unmute" | "kick" | "appoint_mod" | "remove_mod"
  | "delete_room" | "create_room" | "edit_room" | "ban_user" | "unban_user"
  | "resolve_report" | "dismiss_report";

export interface ModerationLogDoc {
  _id: string;
  moderatorId: string;
  targetUserId?: string | null;
  roomId?: string | null;
  actionType: ModerationAction;
  reason: string;
  createdAt: string;
}

const KEYS = {
  users: "db.users",
  rooms: "db.rooms",
  messages: "db.messages",
  members: "db.room_members",
  logs: "db.moderation_logs",
  reports: "db.reports",
};

function read<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}
function write<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
}

export const db = {
  users: {
    all: () => read<UserDoc[]>(KEYS.users, []),
    save: (list: UserDoc[]) => write(KEYS.users, list),
    findById: (id: string) => db.users.all().find((u) => u._id === id),
    findByEmail: (email: string) =>
      db.users.all().find((u) => u.email.toLowerCase() === email.toLowerCase()),
    insert: (u: UserDoc) => { const list = db.users.all(); list.push(u); db.users.save(list); return u; },
    update: (id: string, patch: Partial<UserDoc>) => {
      const list = db.users.all().map((u) => (u._id === id ? { ...u, ...patch } : u));
      db.users.save(list);
      return list.find((u) => u._id === id);
    },
    remove: (id: string) => db.users.save(db.users.all().filter((u) => u._id !== id)),
  },
  rooms: {
    all: () => read<RoomDoc[]>(KEYS.rooms, []),
    save: (list: RoomDoc[]) => write(KEYS.rooms, list),
    findById: (id: string) => db.rooms.all().find((r) => r._id === id),
    insert: (r: RoomDoc) => { const list = db.rooms.all(); list.push(r); db.rooms.save(list); return r; },
    update: (id: string, patch: Partial<RoomDoc>) => {
      const list = db.rooms.all().map((r) => (r._id === id ? { ...r, ...patch } : r));
      db.rooms.save(list);
      return list.find((r) => r._id === id);
    },
    remove: (id: string) => db.rooms.save(db.rooms.all().filter((r) => r._id !== id)),
  },
  messages: {
    all: () => read<MessageDoc[]>(KEYS.messages, []),
    save: (list: MessageDoc[]) => write(KEYS.messages, list),
    byRoom: (roomId: string) =>
      db.messages.all().filter((m) => m.roomId === roomId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    insert: (m: MessageDoc) => { const list = db.messages.all(); list.push(m); db.messages.save(list); return m; },
    softDelete: (id: string) => {
      const list = db.messages.all().map((m) => (m._id === id ? { ...m, deleted: true } : m));
      db.messages.save(list);
    },
  },
  members: {
    all: () => read<RoomMemberDoc[]>(KEYS.members, []),
    save: (list: RoomMemberDoc[]) => write(KEYS.members, list),
    byUser: (userId: string) => db.members.all().filter((m) => m.userId === userId),
    byRoom: (roomId: string) => db.members.all().filter((m) => m.roomId === roomId),
    join: (roomId: string, userId: string) => {
      const list = db.members.all();
      if (list.some((m) => m.roomId === roomId && m.userId === userId)) return;
      list.push({ _id: id("member"), roomId, userId, joinedAt: new Date().toISOString() });
      db.members.save(list);
    },
    leave: (roomId: string, userId: string) =>
      db.members.save(db.members.all().filter((m) => !(m.roomId === roomId && m.userId === userId))),
    removeUser: (userId: string) =>
      db.members.save(db.members.all().filter((m) => m.userId !== userId)),
    removeRoom: (roomId: string) =>
      db.members.save(db.members.all().filter((m) => m.roomId !== roomId)),
  },
  logs: {
    all: () => read<ModerationLogDoc[]>(KEYS.logs, []),
    save: (list: ModerationLogDoc[]) => write(KEYS.logs, list),
    insert: (l: ModerationLogDoc) => { const list = db.logs.all(); list.unshift(l); db.logs.save(list); return l; },
  },
  reports: {
    all: () => read<ReportDoc[]>(KEYS.reports, []),
    save: (list: ReportDoc[]) => write(KEYS.reports, list),
    open: () => db.reports.all().filter((r) => r.status === "open"),
    insert: (r: ReportDoc) => { const list = db.reports.all(); list.unshift(r); db.reports.save(list); return r; },
    update: (id: string, patch: Partial<ReportDoc>) => {
      const list = db.reports.all().map((r) => (r._id === id ? { ...r, ...patch } : r));
      db.reports.save(list);
    },
  },
};

export function id(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function seed() {
  if (localStorage.getItem("db.seeded") === "v2") return;
  const now = new Date().toISOString();
  const admin: UserDoc = { _id: "user_admin", username: "admin", email: "admin@chat.com", password: "admin123", role: "admin", avatar: "A", isOnline: false, createdAt: now };
  const mod: UserDoc = { _id: "user_mod", username: "moderator", email: "mod@chat.com", password: "mod123", role: "moderator", avatar: "M", isOnline: false, createdAt: now };
  const user: UserDoc = { _id: "user_demo", username: "fahri", email: "user@chat.com", password: "user123", role: "user", avatar: "F", isOnline: false, createdAt: now };
  const aria: UserDoc = { _id: "user_aria", username: "aria", email: "aria@chat.com", password: "aria123", role: "user", avatar: "A", isOnline: false, createdAt: now };
  db.users.save([admin, mod, user, aria]);

  const rooms: RoomDoc[] = [
    { _id: "room_general", roomName: "general", description: "Welcome lounge for the whole community", createdBy: admin._id, createdAt: now },
    { _id: "room_frontend", roomName: "frontend", description: "React, Tailwind, design systems", createdBy: admin._id, createdAt: now },
    { _id: "room_backend", roomName: "backend", description: "Node, Express, databases & APIs", createdBy: admin._id, createdAt: now },
    { _id: "room_random", roomName: "random", description: "Off-topic chatter", createdBy: admin._id, createdAt: now },
  ];
  db.rooms.save(rooms);

  const members: RoomMemberDoc[] = [];
  for (const r of rooms) {
    for (const u of [admin, mod, user, aria]) {
      members.push({ _id: id("member"), roomId: r._id, userId: u._id, joinedAt: now });
    }
  }
  db.members.save(members);

  const msgs: MessageDoc[] = [
    { _id: id("msg"), roomId: "room_general", senderId: admin._id, message: "Welcome to the community! 🎉", messageType: "text", createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(), deleted: false },
    { _id: id("msg"), roomId: "room_general", senderId: aria._id, message: "Hey everyone, glad to be here!", messageType: "text", createdAt: new Date(Date.now() - 1000 * 60 * 20).toISOString(), deleted: false },
    { _id: id("msg"), roomId: "room_frontend", senderId: user._id, message: "Anyone using Tailwind v3 with shadcn?", messageType: "text", createdAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(), deleted: false },
    { _id: id("msg"), roomId: "room_backend", senderId: mod._id, message: "Express + Socket.IO is a great combo for realtime apps.", messageType: "text", createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(), deleted: false },
  ];
  db.messages.save(msgs);
  db.logs.save([]);
  db.reports.save([]);

  localStorage.setItem("db.seeded", "v2");
}
