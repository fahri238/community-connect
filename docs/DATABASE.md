# Database Schema — Distributed Real-Time Community Chat

Skema PostgreSQL production-ready untuk aplikasi chat. File SQL lengkap ada di [`database-schema.sql`](./database-schema.sql).

## ERD Ringkas

```
 users (1) ───< room_members >─── (N) rooms
   │                                    │
   ├──< user_roles (RBAC)               │
   ├──< messages (sender) >─────────────┤
   ├──< room_mutes >────────────────────┤
   ├──< reports (reporter / reported) >─┤
   ├──< moderation_logs (mod / target) >┤
   └──< refresh_tokens
```

## Daftar Tabel

| # | Tabel             | Fungsi                                                          |
|---|-------------------|-----------------------------------------------------------------|
| 1 | `users`           | Akun pengguna (auth, profil, status online, ban)                |
| 2 | `user_roles`      | Role pengguna (`user` / `moderator` / `admin`) — terpisah utk RBAC |
| 3 | `rooms`           | Channel/komunitas chat                                          |
| 4 | `room_members`    | Junction: siapa join room mana                                  |
| 5 | `messages`        | Pesan chat (soft-delete via flag `deleted`)                     |
| 6 | `room_mutes`      | Mute per-room (bukan global)                                    |
| 7 | `reports`         | Laporan pesan bermasalah                                        |
| 8 | `moderation_logs` | Audit trail seluruh aksi moderator/admin                        |
| 9 | `refresh_tokens`  | JWT refresh token (rotasi & revocation)                         |

## Mapping ke Mock DB Saat Ini

| Mock collection (`mockDb.ts`) | Tabel SQL                    |
|-------------------------------|------------------------------|
| `db.users`                    | `users` + `user_roles`       |
| `db.rooms`                    | `rooms`                      |
| `db.members`                  | `room_members`               |
| `db.messages`                 | `messages`                   |
| `UserDoc.roomMutes` (map)     | `room_mutes` (normalisasi)   |
| `db.reports`                  | `reports`                    |
| `db.logs`                     | `moderation_logs`            |
| (baru)                        | `refresh_tokens`             |

## Keputusan Desain Penting

- **`user_roles` tabel terpisah** — mencegah privilege escalation, mendukung multi-role, dan aman dipakai dengan RLS.
- **`room_mutes` ternormalisasi** — bukan disimpan sebagai JSON di `users`; bisa di-index `muted_until` untuk cleanup berkala.
- **Soft delete pesan** (`deleted` flag) — riwayat tetap bisa dirujuk oleh `reports`.
- **`refresh_tokens`** — memungkinkan logout-all-devices dan rotasi token.
- **`moderation_logs.target_user_id ON DELETE SET NULL`** — log tetap ada walau user dihapus.

## Contoh RLS Policy

```sql
-- Hanya admin yang bisa lihat semua moderation logs
CREATE POLICY "Admins read all logs"
ON moderation_logs FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- User hanya bisa baca pesan di room yang ia join
CREATE POLICY "Members see room messages"
ON messages FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM room_members
  WHERE room_members.room_id = messages.room_id
    AND room_members.user_id = auth.uid()
));
```
