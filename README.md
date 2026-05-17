# Hubchat — Distributed Real-Time Community Chat Application

Aplikasi web komunitas chat real-time multi-room dengan role-based access control (User / Moderator / Admin).

> **Status saat ini:** 🚀 **Migrasi Backend Selesai 100%!** Sistem simulasi client-side (`localStorage` + `BroadcastChannel`) telah sepenuhnya digantikan oleh real REST API berbasis Node.js/Express.js, database relasional PostgreSQL asli, token autentikasi JWT aman dengan rotasi otomatis, serta sinkronisasi Socket.IO real-time.

---

## Tech Stack (Production Ready)

| Layer            | Arsitektur Baru (Aktif)                              | Keterangan                                       |
|------------------|------------------------------------------------------|--------------------------------------------------|
| Frontend         | React 18 + Vite + TypeScript + Tailwind + shadcn/ui  | Antarmuka modern & responsive dengan Dark Mode   |
| State / Routing  | React Context, React Router v6                       | Guarded routing dengan RBAC (Role-Based Access)  |
| Backend API      | **Node.js + Express.js + TypeScript**                | REST API aman dengan validasi Zod & enkripsi     |
| Database         | **PostgreSQL**                                       | Skema 9 tabel relasional dengan indexing penuh   |
| Real-time Sync   | **Socket.IO** (Server + Client)                      | Komunikasi dua arah instan di seluruh tab/klien  |
| Authentication   | **JWT asli** (Short-lived Access + Refresh Token)    | Sistem login aman dengan rotasi token dinamis    |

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
Buka di 2 tab browser berbeda dengan akun berbeda untuk melihat sinkronisasi Socket.IO real-time secara langsung.

---

## Struktur Project

```
├── src/
│   ├── components/      # Reusable UI (Avatar, RoleBadge, NavLink, ui/)
│   ├── context/         # AuthContext (session, refresh user, async fetch)
│   ├── data/            # mockDb.ts — tipe data & model referensi
│   ├── layouts/         # AppLayout — sidebar + topbar + open reports count
│   ├── pages/           # Login, Register, Dashboard, ChatRoom, Profile,
│   │                    # AdminDashboard, ModeratorDashboard, ManageUsers,
│   │                    # ManageRooms, ModerationLogs, Reports (all async loaded)
│   ├── routes/          # ProtectedRoute (RBAC guard)
│   ├── services/        # api.ts (REST client dengan HTTP fetch & auto-refresh)
│   ├── socket/          # socket.ts — socket.io-client dengan listener caching
│   └── App.tsx          # Routing tree
│
└── server/              # BARKEND Express.js (TypeScript)
    ├── src/
    │   ├── db.ts        # Database connection pool (pg)
    │   ├── migrate.ts   # Database schema migrator otomatis
    │   ├── seed.ts      # Seeder data pengguna & room default
    │   ├── routes/      # REST API endpoints (auth, users, rooms, messages, logs)
    │   └── socket/      # Socket.IO handlers (real-time presence, typing, actions)
```

---

## Database Schema (PostgreSQL)

Skema database relasional telah dimigrasikan sepenuhnya ke PostgreSQL menggunakan rancangan database ternormalisasi di [`docs/database-schema.sql`](./docs/database-schema.sql). Ringkasan 9 tabel:

| # | Tabel             | Keterangan                                                       |
|---|-------------------|------------------------------------------------------------------|
| 1 | `users`           | Akun pengguna (auth, profil, status online, ban timestamp)       |
| 2 | `user_roles`      | RBAC — Terpisah untuk menghindari celah privilege escalation     |
| 3 | `rooms`           | Channel atau room komunitas                                      |
| 4 | `room_members`    | Tabel junction penanda user yang bergabung ke room               |
| 5 | `messages`        | Pesan obrolan dengan tanda soft-delete                           |
| 6 | `room_mutes`      | Hukuman mute per-room dinamis (bukan global)                     |
| 7 | `reports`         | Laporan pesan bermasalah untuk ditinjau moderator                |
| 8 | `moderation_logs` | Audit trail rekam aktivitas tindakan admin & moderator           |
| 9 | `refresh_tokens`  | Tempat validasi token JWT refresh (rotasi & pencabutan akses)    |

---

## 🚀 Panduan Memasang & Menjalankan Aplikasi (Setup Guide)

Ikuti langkah-langkah di bawah ini untuk mengonfigurasi dan menjalankan Hubchat di komputer lokal Anda.

### 1. Prasyarat (Prerequisites)
Pastikan komputer Anda sudah memiliki perangkat lunak berikut:
* [Node.js](https://nodejs.org/) (versi 18 atau lebih baru)
* [PostgreSQL](https://www.postgresql.org/) yang terpasang dan berjalan aktif

### 2. Konfigurasi Environment Variables
Buka file konfigurasi environment server di **`server/.env`**. Sesuaikan parameter kredensial PostgreSQL komputer lokal Anda:

```env
PORT=3001
NODE_ENV=development

# Sesuaikan username, password, host, port, dan nama database PostgreSQL Anda
DATABASE_URL=postgresql://[USERNAME]:[PASSWORD]@localhost:5432/[NAMA_DATABASE]

JWT_SECRET=change-this-to-a-random-secret-in-production
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d

CORS_ORIGIN=http://localhost:8080
```

### 3. Migrasi & Pengisian Awal Database (Migration & Seeding)
Buka terminal baru di direktori root project, lalu jalankan perintah berikut untuk menginstal dependensi server dan memigrasikan database:

```bash
# Pindah ke folder server
cd server

# Instal dependensi backend
npm install

# Jalankan skema migrasi tabel PostgreSQL
npm run migrate

# Masukkan data demo pengguna (Admin, Mod, User) & room bawaan
npm run seed
```

### 4. Menjalankan Server Backend
Setelah migrasi berhasil, jalankan server Express.js + Socket.IO dengan perintah:

```bash
# Di dalam folder server/
npm run dev
```
Server backend akan aktif di `http://localhost:3001` dan siap mendengarkan koneksi Socket.IO.

### 5. Menjalankan Frontend React (Client)
Buka terminal baru di direktori root project utama (di luar folder server), lalu jalankan perintah berikut:

```bash
# Jalankan di folder root community-connect
npm install

# Start server pengembangan Vite
npm run dev
```
Aplikasi frontend akan terbuka di browser lokal Anda (biasanya di `http://localhost:8080` atau port default Vite lainnya).

---

## 🎨 Penjelasan Teknis Refactoring & Arsitektur Baru

Selama proses migrasi dari *mock* ke backend production, kami melakukan beberapa peningkatan arsitektural yang krusial untuk memastikan kestabilan dan performa tinggi:

### A. Konversi Asinkron Penuh pada 11 Halaman Frontend
Versi mock sebelumnya mengembalikan data secara langsung (*synchronous*), namun pada database asli PostgreSQL, semua query membutuhkan waktu untuk merespons (*asynchronous*).
Kami merefaktor seluruh file halaman dan layout dengan menyingkirkan pemanggilan API langsung saat render. Kami memperkenalkan **React States (`useState`)** dan **`useEffect` hooks** untuk memuat data di balik layar secara asinkron tanpa membekukan halaman (*no UI-blocking*), lengkap dengan indikator animasi *loading* premium.

### B. Custom Socket.IO Subscriber Off-Wrapper
Mock chat sebelumnya menggunakan browser `BroadcastChannel` API yang mengembalikan fungsi unsubscribe saat dipanggil:
```typescript
const unsubscribe = socket.on(EV.sendMessage, callback);
```
Sedangkan pada pustaka `socket.io-client` bawaan, pembatalan langganan harus dilakukan secara manual melalui `socket.off(event, callback)`. 
Kami merancang wrapper khusus di [`src/socket/socket.ts`](./src/socket/socket.ts) agar tetap mengembalikan fungsi unsubscribe. Hal ini membuat transisi Socket.IO berjalan mulus tanpa merusak kode pembersihan memori (*cleanup memory*) di bagian akhir fungsi `useEffect` pada berbagai komponen antarmuka chat.

### C. Desain Gabungan Database (High-Performance SQL Joins)
Untuk menghindari masalah performa *N+1 query* (di mana frontend harus melakukan panggilan API profil berulang kali untuk setiap pesan atau log yang dirender), kami mendesain SQL Join di sisi backend:
1. **Pesan Terbaru (Recent Messages)**: Menggabungkan tabel `messages`, `users`, dan `rooms` agar langsung menyertakan nama pengirim, avatar, dan nama room dalam satu kali panggilan database.
2. **Log Moderasi (Moderation Logs)**: Menggabungkan `moderation_logs` dengan tabel `users` (moderator & target) serta `rooms` secara efisien.
3. **Laporan Masalah (User Reports)**: Secara otomatis menggabungkan detail pelapor, pelaku, nama room, dan konten pesan asli yang dilaporkan.

---

## 🔍 Pemecahan Masalah (Troubleshooting)

* **Error: Password authentication failed for user "postgres"**
  * *Solusi:* Kredensial PostgreSQL di berkas `server/.env` salah. Pastikan password PostgreSQL lokal yang Anda masukkan sudah sesuai.
* **Error: PSSecurityException (Script Execution Disabled)**
  * *Solusi:* Kebijakan keamanan Windows PowerShell memblokir jalannya script. Kami telah menyiasatinya di sistem Anda dengan menjalankan semua perintah terminal lewat pembungkus Command Prompt `cmd.exe /c` (Contoh: `cmd.exe /c npm run migrate`).
* **Ingin Reset Database?**
  * *Solusi:* Anda cukup masuk ke PostgreSQL CLI/pgAdmin, hapus database (`DROP DATABASE hubchat; CREATE DATABASE hubchat;`), lalu jalankan kembali `npm run migrate` dan `npm run seed` di direktori `server`.
