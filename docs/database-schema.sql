-- ============================================================
-- Distributed Real-Time Community Chat Application
-- PostgreSQL Database Schema
-- ============================================================

-- ===== ENUMS =====
CREATE TYPE app_role AS ENUM ('user', 'moderator', 'admin');

-- ============================================================
-- 1. USERS
-- ============================================================
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      VARCHAR(50)  NOT NULL UNIQUE,
    email         VARCHAR(100) NOT NULL UNIQUE,
    password      VARCHAR(255) NOT NULL,           -- bcrypt hash
    avatar        VARCHAR(255),
    is_online     BOOLEAN      DEFAULT false,
    banned_until  TIMESTAMPTZ,
    created_at    TIMESTAMPTZ  DEFAULT now(),
    updated_at    TIMESTAMPTZ  DEFAULT now()
);

CREATE INDEX idx_users_email        ON users(email);
CREATE INDEX idx_users_username     ON users(username);
CREATE INDEX idx_users_banned_until ON users(banned_until);

-- ============================================================
-- 2. USER_ROLES  (separate table — RBAC best practice)
-- ============================================================
CREATE TABLE user_roles (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role       app_role NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (user_id, role)
);

CREATE INDEX idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX idx_user_roles_role    ON user_roles(role);

-- ============================================================
-- 3. ROOMS
-- ============================================================
CREATE TABLE rooms (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_name   VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_by  UUID NOT NULL REFERENCES users(id),
    created_at  TIMESTAMPTZ DEFAULT now(),
    updated_at  TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_rooms_room_name  ON rooms(room_name);
CREATE INDEX idx_rooms_created_by ON rooms(created_by);

-- ============================================================
-- 4. ROOM_MEMBERS  (junction users <-> rooms)
-- ============================================================
CREATE TABLE room_members (
    id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id   UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (room_id, user_id)
);

CREATE INDEX idx_members_room_id ON room_members(room_id);
CREATE INDEX idx_members_user_id ON room_members(user_id);

-- ============================================================
-- 5. MESSAGES
-- ============================================================
CREATE TABLE messages (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id      UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    sender_id    UUID NOT NULL REFERENCES users(id),
    message      TEXT NOT NULL,
    message_type VARCHAR(20) DEFAULT 'text' CHECK (message_type IN ('text', 'system')),
    deleted      BOOLEAN     DEFAULT false,
    created_at   TIMESTAMPTZ DEFAULT now(),
    edited_at    TIMESTAMPTZ
);

CREATE INDEX idx_messages_room_id_created_at ON messages(room_id, created_at DESC);
CREATE INDEX idx_messages_sender_id          ON messages(sender_id);

-- ============================================================
-- 6. ROOM_MUTES  (per-room mute, not global)
-- ============================================================
CREATE TABLE room_mutes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    room_id     UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    muted_until TIMESTAMPTZ NOT NULL,
    muted_by    UUID NOT NULL REFERENCES users(id),
    created_at  TIMESTAMPTZ DEFAULT now(),
    UNIQUE (user_id, room_id)
);

CREATE INDEX idx_mutes_user_id     ON room_mutes(user_id);
CREATE INDEX idx_mutes_room_id     ON room_mutes(room_id);
CREATE INDEX idx_mutes_muted_until ON room_mutes(muted_until);

-- ============================================================
-- 7. REPORTS
-- ============================================================
CREATE TABLE reports (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id       UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    room_id          UUID NOT NULL REFERENCES rooms(id)    ON DELETE CASCADE,
    reported_by      UUID NOT NULL REFERENCES users(id),
    reported_user_id UUID NOT NULL REFERENCES users(id),
    reason           TEXT NOT NULL,
    status           VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    resolved_by      UUID REFERENCES users(id),
    resolved_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_reports_status           ON reports(status);
CREATE INDEX idx_reports_reported_user_id ON reports(reported_user_id);
CREATE INDEX idx_reports_room_id          ON reports(room_id);

-- ============================================================
-- 8. MODERATION_LOGS
-- ============================================================
CREATE TABLE moderation_logs (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    moderator_id   UUID NOT NULL REFERENCES users(id),
    target_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    room_id        UUID REFERENCES rooms(id) ON DELETE SET NULL,
    action_type    VARCHAR(50) NOT NULL,
    reason         TEXT DEFAULT '',
    created_at     TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_logs_moderator_id ON moderation_logs(moderator_id);
CREATE INDEX idx_logs_action_type  ON moderation_logs(action_type);
CREATE INDEX idx_logs_created_at   ON moderation_logs(created_at DESC);

-- ============================================================
-- 9. REFRESH_TOKENS  (JWT rotation / revocation)
-- ============================================================
CREATE TABLE refresh_tokens (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token      VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_refresh_tokens_token   ON refresh_tokens(token);
CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens(user_id);

-- ============================================================
-- SECURITY DEFINER: has_role()
-- ============================================================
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
