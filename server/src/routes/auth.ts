import { Router, type Request, type Response } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import pool from "../db.js";
import {
  signAccess,
  signRefresh,
  verifyRefresh,
  revokeRefresh,
  revokeAllRefresh,
  getHighestRole,
} from "../auth.js";
import { validate } from "../middleware/validate.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// ─── Schemas ────────────────────────────────────────────────
const registerSchema = z.object({
  username: z.string().min(2).max(50),
  email: z.string().email().max(100),
  password: z.string().min(6).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

// ─── POST /api/auth/register ────────────────────────────────
router.post("/register", validate(registerSchema), async (req: Request, res: Response) => {
  try {
    const { username, email, password } = req.body;

    // Check unique email
    const { rows: existingEmail } = await pool.query(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1)",
      [email]
    );
    if (existingEmail.length > 0) {
      res.status(409).json({ error: "Email already registered" });
      return;
    }

    // Check unique username
    const { rows: existingUser } = await pool.query(
      "SELECT id FROM users WHERE LOWER(username) = LOWER($1)",
      [username]
    );
    if (existingUser.length > 0) {
      res.status(409).json({ error: "Username already taken" });
      return;
    }

    const hash = await bcrypt.hash(password, 10);
    const avatar = username.slice(0, 1).toUpperCase();

    const { rows } = await pool.query(
      `INSERT INTO users (username, email, password, avatar, is_online)
       VALUES ($1, $2, $3, $4, true) RETURNING *`,
      [username, email, hash, avatar]
    );
    const user = rows[0];

    // Assign default "user" role
    await pool.query(
      `INSERT INTO user_roles (user_id, role) VALUES ($1, 'user'::app_role)`,
      [user.id]
    );

    // Auto-join "general" room
    const { rows: generalRoom } = await pool.query(
      "SELECT id FROM rooms WHERE room_name = 'general' LIMIT 1"
    );
    if (generalRoom.length > 0) {
      await pool.query(
        `INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)
         ON CONFLICT (room_id, user_id) DO NOTHING`,
        [generalRoom[0].id, user.id]
      );
    }

    const role = "user";
    const accessToken = signAccess({ sub: user.id, username: user.username, role });
    const refreshToken = await signRefresh(user.id);

    res.status(201).json({
      token: accessToken,
      refreshToken,
      user: formatUser(user, role),
    });
  } catch (err: any) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/auth/login ───────────────────────────────────
router.post("/login", validate(loginSchema), async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    const { rows } = await pool.query(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1)",
      [email]
    );
    if (rows.length === 0) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      res.status(401).json({ error: "Invalid credentials" });
      return;
    }

    // Check ban
    if (user.banned_until && new Date(user.banned_until) > new Date()) {
      res.status(403).json({
        error: `Account suspended until ${new Date(user.banned_until).toLocaleString()}`,
      });
      return;
    }

    // Set online
    await pool.query("UPDATE users SET is_online = true WHERE id = $1", [user.id]);

    const role = await getHighestRole(user.id);
    const accessToken = signAccess({ sub: user.id, username: user.username, role });
    const refreshToken = await signRefresh(user.id);

    res.json({
      token: accessToken,
      refreshToken,
      user: formatUser({ ...user, is_online: true }, role),
    });
  } catch (err: any) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/auth/logout ─────────────────────────────────
router.post("/logout", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.sub;

    // Revoke refresh token if provided
    const { refreshToken } = req.body ?? {};
    if (refreshToken) {
      await revokeRefresh(refreshToken);
    }

    // Set offline
    await pool.query("UPDATE users SET is_online = false WHERE id = $1", [userId]);

    res.json({ success: true });
  } catch (err: any) {
    console.error("Logout error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/auth/refresh ────────────────────────────────
router.post("/refresh", validate(refreshSchema), async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    const payload = await verifyRefresh(refreshToken);
    if (!payload) {
      res.status(401).json({ error: "Invalid or expired refresh token" });
      return;
    }

    // Rotate: revoke old, issue new
    await revokeRefresh(refreshToken);

    const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [payload.sub]);
    if (rows.length === 0) {
      res.status(401).json({ error: "User not found" });
      return;
    }

    const user = rows[0];
    const role = await getHighestRole(user.id);
    const newAccess = signAccess({ sub: user.id, username: user.username, role });
    const newRefresh = await signRefresh(user.id);

    res.json({
      token: newAccess,
      refreshToken: newRefresh,
      user: formatUser(user, role),
    });
  } catch (err: any) {
    console.error("Refresh error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/auth/me ───────────────────────────────────────
router.get("/me", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [req.user!.sub]);
    if (rows.length === 0) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    const user = rows[0];
    const role = await getHighestRole(user.id);
    res.json({ user: formatUser(user, role) });
  } catch (err: any) {
    console.error("Me error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── Helper ─────────────────────────────────────────────────
function formatUser(row: any, role: string) {
  return {
    _id: row.id,
    username: row.username,
    email: row.email,
    role,
    avatar: row.avatar ?? row.username?.slice(0, 1).toUpperCase(),
    isOnline: row.is_online ?? false,
    bannedUntil: row.banned_until ? new Date(row.banned_until).getTime() : null,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

export default router;
