# Database Schema Plan: Distributed Real-Time Community Chat Application

## Overview

Mengubah mock collections (`localStorage`) menjadi skema database PostgreSQL/SQL (production-ready) dengan **proper normalization**, **foreign key constraints**, **indexes**, dan **RLS-ready structure**.

---

## Entity Relationship Diagram

````text
 users (1) ───< room_members >─── (1) rooms
   │                                    │
   │  (1) ──< messages >─── (1)        │
   │       sender_id   room_id          │
   │                                    │
   │  (1) ──< room_mutes >─── (1)      │
   │       user_id     room_id          │
   │                                    │
   │  (1) ──< reports >─── (N)         │
   │       reported_by, reported_user │
   │                                    │
   │  (1) ──< moderation_logs >────     │
   │       moderator_id, target_user_id │
   │                                    │
   │  (1) ──< refresh_tokens >          │
   │                                    │
   │  (1) ──< user_roles > (N roles)    │
````

---

## Table Definitions

### 1. users

| Column      | Type        | Constraints                          |
|-------------|-------------|--------------------------------------|
| id          | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| username    | varchar(50) | NOT NULL, UNIQUE                     |
| email       | varchar(100)| NOT NULL, UNIQUE                     |
| password    | varchar(255)| NOT NULL (bcrypt hash)               |
| avatar      | varchar(255)| nullable                             |
| is_online   | boolean     | DEFAULT false                        |
| banned_until| timestamptz | nullable                             |
| created_at  | timestamptz | DEFAULT now()                        |
| updated_at  | timestamptz | DEFAULT now()                        |

**Indexes:** `idx_users_email`, `idx_users_username`, `idx_users_banned_until`

### 2. user_roles (Split from users — security requirement)

| Column      | Type        | Constraints                                   |
|-------------|-------------|-----------------------------------------------|
| id          | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid()        |
| user_id     | uuid        | NOT NULL, REFERENCES users(id) ON DELETE CASCADE |
| role        | app_role    | NOT NULL, CHECK IN ('user','moderator','admin') |
| created_at  | timestamptz | DEFAULT now()                                 |

**Constraints:** UNIQUE(user_id, role)

**Indexes:** `idx_user_roles_user_id`, `idx_user_roles_role`

### 3. rooms

| Column      | Type        | Constraints                          |
|-------------|-------------|--------------------------------------|
| id          | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| room_name   | varchar(100)| NOT NULL, UNIQUE                     |
| description | text        | nullable                             |
| created_by  | uuid        | NOT NULL, REFERENCES users(id)       |
| created_at  | timestamptz | DEFAULT now()                        |
| updated_at  | timestamptz | DEFAULT now()                        |

**Indexes:** `idx_rooms_room_name`, `idx_rooms_created_by`

### 4. room_members (Junction table)

| Column      | Type        | Constraints                          |
|-------------|-------------|--------------------------------------|
| id          | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| room_id     | uuid        | NOT NULL, REFERENCES rooms(id) ON DELETE CASCADE |
| user_id     | uuid        | NOT NULL, REFERENCES users(id) ON DELETE CASCADE |
| joined_at   | timestamptz | DEFAULT now()                        |

**Constraints:** UNIQUE(room_id, user_id)

**Indexes:** `idx_members_room_id`, `idx_members_user_id`

### 5. messages

| Column       | Type        | Constraints                          |
|--------------|-------------|--------------------------------------|
| id           | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| room_id      | uuid        | NOT NULL, REFERENCES rooms(id) ON DELETE CASCADE |
| sender_id    | uuid        | NOT NULL, REFERENCES users(id)       |
| message      | text        | NOT NULL                             |
| message_type | varchar(20) | DEFAULT 'text', CHECK IN ('text','system') |
| deleted      | boolean     | DEFAULT false                        |
| created_at   | timestamptz | DEFAULT now()                        |
| edited_at    | timestamptz | nullable                             |

**Indexes:** `idx_messages_room_id_created_at`, `idx_messages_sender_id`

### 6. room_mutes (Per-room mute — extracted from user document)

| Column      | Type        | Constraints                          |
|-------------|-------------|--------------------------------------|
| id          | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| user_id     | uuid        | NOT NULL, REFERENCES users(id) ON DELETE CASCADE |
| room_id     | uuid        | NOT NULL, REFERENCES rooms(id) ON DELETE CASCADE |
| muted_until | timestamptz | NOT NULL                             |
| muted_by    | uuid        | NOT NULL, REFERENCES users(id)       |
| created_at  | timestamptz | DEFAULT now()                        |

**Constraints:** UNIQUE(user_id, room_id)

**Indexes:** `idx_mutes_user_id`, `idx_mutes_room_id`, `idx_mutes_muted_until`

### 7. reports

| Column          | Type        | Constraints                          |
|-----------------|-------------|--------------------------------------|
| id              | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| message_id      | uuid        | NOT NULL, REFERENCES messages(id) ON DELETE CASCADE |
| room_id         | uuid        | NOT NULL, REFERENCES rooms(id) ON DELETE CASCADE |
| reported_by     | uuid        | NOT NULL, REFERENCES users(id)     |
| reported_user_id| uuid        | NOT NULL, REFERENCES users(id)       |
| reason          | text        | NOT NULL                             |
| status          | varchar(20) | DEFAULT 'open', CHECK IN ('open','resolved','dismissed') |
| resolved_by     | uuid        | REFERENCES users(id), nullable       |
| resolved_at     | timestamptz | nullable                             |
| created_at      | timestamptz | DEFAULT now()                        |

**Indexes:** `idx_reports_status`, `idx_reports_reported_user_id`, `idx_reports_room_id`

### 8. moderation_logs

| Column       | Type        | Constraints                          |
|--------------|-------------|--------------------------------------|
| id           | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| moderator_id | uuid        | NOT NULL, REFERENCES users(id)       |
| target_user_id | uuid      | REFERENCES users(id) ON DELETE SET NULL |
| room_id      | uuid        | REFERENCES rooms(id) ON DELETE SET NULL |
| action_type  | varchar(50) | NOT NULL                             |
| reason       | text        | DEFAULT ''                           |
| created_at   | timestamptz | DEFAULT now()                        |

**Indexes:** `idx_logs_moderator_id`, `idx_logs_action_type`, `idx_logs_created_at`

### 9. refresh_tokens

| Column     | Type        | Constraints                          |
|------------|-------------|--------------------------------------|
| id         | uuid        | PRIMARY KEY, DEFAULT gen_random_uuid() |
| user_id    | uuid        | NOT NULL, REFERENCES users(id) ON DELETE CASCADE |
| token      | varchar(255)| NOT NULL, UNIQUE                     |
| expires_at | timestamptz | NOT NULL                             |
| created_at | timestamptz | DEFAULT now()                        |

**Indexes:** `idx_refresh_tokens_token`, `idx_refresh_tokens_user_id`

---

## Enums

```sql
CREATE TYPE app_role AS ENUM ('user', 'moderator', 'admin');
```

## Full SQL Script (PostgreSQL)

```sql
-- Enums
CREATE TYPE app_role AS ENUM ('user', 'moderator', 'admin');

-- Users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    avatar VARCHAR(255),
    is_online BOOLEAN DEFAULT false,
    banned_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- User Roles (separate table for RBAC)
CREATE TABLE user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role app_role NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (user_id, role)
);

-- Rooms
CREATE TABLE rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Room Members
CREATE TABLE room_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (room_id, user_id)
);

-- Messages
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id),
    message TEXT NOT NULL,
    message_type VARCHAR(20) DEFAULT 'text' CHECK (message_type IN ('text', 'system')),
    deleted BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    edited_at TIMESTAMPTZ
);

-- Room Mutes (per-room, not global)
CREATE TABLE room_mutes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    muted_until TIMESTAMPTZ NOT NULL,
    muted_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (user_id, room_id)
);

-- Reports
CREATE TABLE reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    reported_by UUID NOT NULL REFERENCES users(id),
    reported_user_id UUID NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    resolved_by UUID REFERENCES users(id),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Moderation Logs
CREATE TABLE moderation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    moderator_id UUID NOT NULL REFERENCES users(id),
    target_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
    action_type VARCHAR(50) NOT NULL,
    reason TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Refresh Tokens
CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_banned_until ON users(banned_until);

CREATE INDEX idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX idx_user_roles_role ON user_roles(role);

CREATE INDEX idx_rooms_room_name ON rooms(room_name);
CREATE INDEX idx_rooms_created_by ON rooms(created_by);

CREATE INDEX idx_members_room_id ON room_members(room_id);
CREATE INDEX idx_members_user_id ON room_members(user_id);

CREATE INDEX idx_messages_room_id_created_at ON messages(room_id, created_at DESC);
CREATE INDEX idx_messages_sender_id ON messages(sender_id);

CREATE INDEX idx_mutes_user_id ON room_mutes(user_id);
CREATE INDEX idx_mutes_room_id ON room_mutes(room_id);
CREATE INDEX idx_mutes_muted_until ON room_mutes(muted_until);

CREATE INDEX idx_reports_status ON reports(status);
CREATE INDEX idx_reports_reported_user_id ON reports(reported_user_id);
CREATE INDEX idx_reports_room_id ON reports(room_id);

CREATE INDEX idx_logs_moderator_id ON moderation_logs(moderator_id);
CREATE INDEX idx_logs_action_type ON moderation_logs(action_type);
CREATE INDEX idx_logs_created_at ON moderation_logs(created_at DESC);

CREATE INDEX idx_refresh_tokens_token ON refresh_tokens(token);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);

-- Security Definer Function for Role Check
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
```

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| `user_roles` as separate table | Avoids privilege escalation; allows multi-role per user; works cleanly with RLS |
| `room_mutes` as separate table (not JSON/map on user) | Properly normalized; queryable by room; easy to index `muted_until` for cleanup |
| Soft delete on `messages` (`deleted` flag) | Preserves chat history for moderation/reports; referenced by `reports` table |
| `refresh_tokens` table | Enables secure token rotation and revocation (logout all devices) |
| `moderation_logs.target_user_id` uses `SET NULL` | Log survives even if user is fully deleted |

---

## RLS Policy Examples (for Supabase/Lovable Cloud)

```sql
-- Users can only read their own refresh tokens
CREATE POLICY "Users own their tokens"
ON refresh_tokens FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Only admins can read all moderation logs
CREATE POLICY "Admins read all logs"
ON moderation_logs FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Users can only read messages in rooms they joined
CREATE POLICY "Members see room messages"
ON messages FOR SELECT
TO authenticated
USING (EXISTS (
    SELECT 1 FROM room_members
    WHERE room_members.room_id = messages.room_id AND room_members.user_id = auth.uid()
));
```