# Hubchat — Distributed Real-Time Community Chat Application

Aplikasi web komunitas chat real-time multi-room dengan role-based access control (User / Moderator / Admin).

> **Status saat ini:** Frontend selesai, backend masih *pretend* (disimulasikan di sisi client menggunakan `localStorage` + `BroadcastChannel`). Skema database production sudah dirancang dan menunggu implementasi.

---

## Tech Stack

| Layer            | Saat ini (simulasi)                                  | Rencana production                          |
|------------------|------------------------------------------------------|---------------------------------------------|
| Frontend         | React 18 + Vite + TypeScript + Tailwind + shadcn/ui  | (tetap)                                     |
| State / Routing  | React Context, React Router                          | (tetap)                                     |
| Backend          | Mock services di `src/services/api.ts`               | **Node.js + Express.js**                    |
| Database         | `localStorage` via `src/data/mockDb.ts`              | **PostgreSQL** (atau MongoDB) — schema siap |
| Real-time        | `BroadcastChannel` API antar tab (`src/socket/`)     | **Socket.IO** (server + client)             |
| Auth             | Mock JWT di `src/services/jwt.ts`                    | **JWT asli** (access + refresh token)       |

---

## Fitur per Role

### User
Register, Login/Logout, Edit profile, Lihat & search room, Join/Leave room, Kirim & terima pesan realtime, Riwayat chat, User online list, Typing indicator, Search chat, Report message.

### Moderator (semua fitur User +)
Delete message, Mute user **per-room**, Kick user, Monitor aktivitas room, Lihat moderation logs, Tangani report, Tinjau pesan bermasalah.

### Admin (semua fitur Moderator +)
Manage seluruh user, Create/Edit/Delete room, Assign/Remove role, Appoint moderator, Suspend/Ban user, Statistik aplikasi, Manage seluruh moderation logs & room.

### Test Credentials (seeded otomatis)
```
Admin     : admin@chat.com / admin123
Moderator : mod@chat.com   / mod123
User      : user@chat.com  / user123
```
Buka di 2 tab berbeda dengan akun berbeda untuk melihat real-time sync.

---

## Struktur Project

```
src/
├── components/      # Reusable UI (Avatar, RoleBadge, NavLink, ui/)
├── context/         # AuthContext (session, refresh user)
├── data/            # mockDb.ts — pretend MongoDB collections (localStorage)
├── layouts/         # AppLayout — sidebar + topbar
├── pages/           # Login, Register, Dashboard, ChatRoom, Profile,
│                    # AdminDashboard, ModeratorDashboard, ManageUsers,
│                    # ManageRooms, ModerationLogs, Reports
├── routes/          # ProtectedRoute (RBAC guard)
├── services/        # api.ts (mock REST), jwt.ts (mock JWT)
├── socket/          # socket.ts — pretend Socket.IO via BroadcastChannel
└── App.tsx          # Routing tree

docs/
├── DATABASE.md          # Penjelasan skema database
└── database-schema.sql  # SQL siap-pakai (PostgreSQL): 9 tabel + RBAC
```

---

## Database Schema (Production-Ready)

Skema lengkap ada di [`docs/database-schema.sql`](./docs/database-schema.sql). Ringkasan 9 tabel:

| # | Tabel             | Keterangan                                                       |
|---|-------------------|------------------------------------------------------------------|
| 1 | `users`           | Akun (auth, profil, online, ban)                                 |
| 2 | `user_roles`      | RBAC — **terpisah** untuk hindari privilege escalation           |
| 3 | `rooms`           | Channel komunitas                                                |
| 4 | `room_members`    | Junction users <-> rooms                                         |
| 5 | `messages`        | Pesan chat (soft-delete)                                         |
| 6 | `room_mutes`      | Mute **per-room** (bukan global)                                 |
| 7 | `reports`         | Laporan pesan bermasalah                                         |
| 8 | `moderation_logs` | Audit trail aksi moderator/admin                                 |
| 9 | `refresh_tokens`  | JWT refresh token (rotasi & revocation)                          |

Detail kolom, index, foreign key, dan contoh RLS policy: lihat [`docs/DATABASE.md`](./docs/DATABASE.md).

---

## Apa yang SUDAH Dikerjakan

- [x] Seluruh UI (dark theme modern, Discord-like) + responsive
- [x] Auth flow (register, login, logout) + mock JWT
- [x] RBAC dengan `ProtectedRoute` dan 3 dashboard berbeda
- [x] Chat room realtime (sync antar tab via `BroadcastChannel`)
- [x] Typing indicator, online list, search room/chat
- [x] Moderation: delete message, mute **per-room**, kick, ban, reports
- [x] Admin: CRUD room, assign role, statistik
- [x] Reactive UI sync via `auth:refresh` event
- [x] Skema database SQL (9 tabel + enum + `has_role()` function)

## Apa yang SELANJUTNYA Dikerjakan (Backend Implementation)

> **Catatan untuk AI/developer berikutnya:** semua logika bisnis saat ini berada di `src/services/api.ts` dan `src/data/mockDb.ts`. Function signature di `api.ts` sengaja dibuat menyerupai REST endpoint Express agar migrasi mudah — cukup ganti implementasi internalnya dari `localStorage` ke HTTP `fetch` ke backend asli.

### 1. Setup Backend Express.js
- [ ] Init project `server/` (Express + TypeScript)
- [ ] Connect ke database (PostgreSQL via Prisma/Drizzle, atau MongoDB via Mongoose)
- [ ] Jalankan migration dari `docs/database-schema.sql`
- [ ] Seed data (4 user demo + 4 room default — lihat `seed()` di `mockDb.ts`)

### 2. REST API Endpoints (mengikuti `src/services/api.ts`)
- [ ] `POST /api/auth/register` `POST /api/auth/login` `POST /api/auth/logout` `POST /api/auth/refresh`
- [ ] `GET/PATCH /api/users`, `PATCH /api/users/:id/role`, `POST /api/users/:id/ban`
- [ ] `GET/POST/PATCH/DELETE /api/rooms`, `POST /api/rooms/:id/join|leave`
- [ ] `GET/POST /api/rooms/:id/messages`, `DELETE /api/messages/:id`
- [ ] `POST /api/rooms/:id/mute` (per-room mute)
- [ ] `GET/POST /api/reports`, `PATCH /api/reports/:id`
- [ ] `GET /api/moderation-logs`

### 3. Authentication Asli
- [ ] Hash password dengan **bcrypt** (saat ini plain-text di mock)
- [ ] JWT access token (short-lived) + refresh token (`refresh_tokens` table)
- [ ] Middleware `requireAuth` + `requireRole('admin'|'moderator')`

### 4. Real-time dengan Socket.IO
- [ ] Replace `src/socket/socket.ts` dari `BroadcastChannel` → `socket.io-client`
- [ ] Server events: `joinRoom`, `leaveRoom`, `sendMessage`, `typing`, `deleteMessage`, `muteUser`, `banUser`, `reportMessage`, `roleChanged`
- [ ] Authenticate socket via JWT pada handshake

### 5. Frontend Migration
- [ ] Ganti isi function di `src/services/api.ts` dari panggilan `db.*` → `fetch('/api/...')`
- [ ] Tambahkan axios/fetch wrapper dengan auto-attach Authorization header + auto-refresh token
- [ ] **JANGAN ubah** signature function publik di `api.ts` — komponen UI sudah memanggilnya, jadi kontraknya harus dipertahankan
- [ ] Hapus `src/data/mockDb.ts` setelah backend stabil

### 6. Security & Deployment
- [ ] Environment variables (`JWT_SECRET`, `DATABASE_URL`, `CORS_ORIGIN`)
- [ ] Rate limiting (express-rate-limit) untuk auth endpoints
- [ ] Input validation (zod) di setiap endpoint
- [ ] Deploy: backend (Railway/Render) + database (Neon/Supabase) + frontend (Vercel/Lovable)

---

## Menjalankan Project (Saat Ini)

```bash
npm install
npm run dev
```

Tidak butuh backend — semua data hidup di `localStorage` browser. Reset dengan `localStorage.clear()` di DevTools console (lalu reload untuk re-seed).

---

## Catatan Penting untuk AI Berikutnya

1. **Mock layer ada 3 file utama:** `src/data/mockDb.ts`, `src/services/api.ts`, `src/socket/socket.ts`. Ketiganya sengaja dipisah agar bisa di-replace satu per satu.
2. **Per-room mute** disimpan sebagai `roomMutes: Record<roomId, mutedUntil>` di mock — di production sudah dinormalisasi jadi tabel `room_mutes`.
3. **Role disimpan di tabel terpisah** (`user_roles`) bukan di `users` — ini disengaja untuk security (lihat `docs/DATABASE.md`).
4. **`auth:refresh` window event** dipakai `AuthContext` agar UI re-render otomatis saat data user berubah (role/mute). Pertahankan pola ini saat migrasi ke socket asli.
5. **Soft-delete pesan** (`deleted: true`) — jangan hard-delete karena di-refer oleh tabel `reports`.
