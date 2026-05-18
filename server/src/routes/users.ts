import { Router, type Request, type Response } from "express";
import { z } from "zod";
import pool from "../db.js";
import { getHighestRole, revokeAllRefresh } from "../auth.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

// ─── Helper: format DB row → frontend-compatible user ───────
async function formatUser(row: any): Promise<any> {
  const role = await getHighestRole(row.id);

  // Get per-room mutes
  const { rows: muteRows } = await pool.query(
    `SELECT room_id, muted_until FROM room_mutes
     WHERE user_id = $1 AND muted_until > NOW()`,
    [row.id]
  );
  const roomMutes: Record<string, number> = {};
  for (const m of muteRows) {
    roomMutes[m.room_id] = new Date(m.muted_until).getTime();
  }

  return {
    _id: row.id,
    username: row.username,
    email: row.email,
    role,
    avatar: row.avatar ?? row.username?.slice(0, 1).toUpperCase(),
    isOnline: row.is_online ?? false,
    roomMutes: Object.keys(roomMutes).length > 0 ? roomMutes : undefined,
    bannedUntil: row.banned_until ? new Date(row.banned_until).getTime() : null,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

// ─── GET /api/users ────────────────────────────────────────
router.get("/", requireAuth, async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT * FROM users ORDER BY created_at ASC");
    const users = await Promise.all(rows.map(formatUser));
    res.json(users);
  } catch (err) {
    console.error("List users error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/users/online ─────────────────────────────────
router.get("/online", requireAuth, async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT * FROM users WHERE is_online = true ORDER BY username");
    const users = await Promise.all(rows.map(formatUser));
    res.json(users);
  } catch (err) {
    console.error("Online users error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/users/search?q=... ───────────────────────────
router.get("/search", requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string ?? "").trim().toLowerCase();
    let rows: any[];
    if (!q) {
      ({ rows } = await pool.query("SELECT * FROM users ORDER BY username"));
    } else {
      ({ rows } = await pool.query(
        `SELECT * FROM users WHERE LOWER(username) LIKE $1 OR LOWER(email) LIKE $1 ORDER BY username`,
        [`%${q}%`]
      ));
    }
    const users = await Promise.all(rows.map(formatUser));
    res.json(users);
  } catch (err) {
    console.error("Search users error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/users/:id ────────────────────────────────────
router.get("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [req.params.id]);
    if (rows.length === 0) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    const user = await formatUser(rows[0]);
    res.json(user);
  } catch (err) {
    console.error("Get user error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── PATCH /api/users/:id ──────────────────────────────────
const updateUserSchema = z.object({
  username: z.string().min(2).max(50).optional(),
  avatar: z.string().max(255).optional(),
}).strict();

router.patch("/:id", requireAuth, validate(updateUserSchema), async (req: Request, res: Response) => {
  try {
    const targetId = req.params.id;
    // Only self or admin can update
    if (req.user!.sub !== targetId && req.user!.role !== "admin") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const sets: string[] = [];
    const vals: any[] = [];
    let idx = 1;

    if (req.body.username) {
      sets.push(`username = $${idx++}`);
      vals.push(req.body.username);
    }
    if (req.body.avatar) {
      sets.push(`avatar = $${idx++}`);
      vals.push(req.body.avatar);
    }

    if (sets.length === 0) {
      res.status(400).json({ error: "No fields to update" });
      return;
    }

    sets.push(`updated_at = NOW()`);
    vals.push(targetId);

    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(", ")} WHERE id = $${idx} RETURNING *`,
      vals
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const user = await formatUser(rows[0]);
    res.json(user);
  } catch (err) {
    console.error("Update user error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── PATCH /api/users/:id/role ─────────────────────────────
const setRoleSchema = z.object({
  role: z.enum(["user", "moderator", "admin"]),
});

router.patch("/:id/role", requireAuth, requireRole("admin"), validate(setRoleSchema), async (req: Request, res: Response) => {
  try {
    const userId = req.params.id;
    const newRole = req.body.role;

    // Clear existing roles and re-assign
    await pool.query("DELETE FROM user_roles WHERE user_id = $1", [userId]);

    // Admin gets all roles, moderator gets mod+user, user gets just user
    const rolesToInsert: string[] = [];
    if (newRole === "admin") rolesToInsert.push("admin", "moderator", "user");
    else if (newRole === "moderator") rolesToInsert.push("moderator", "user");
    else rolesToInsert.push("user");

    for (const r of rolesToInsert) {
      await pool.query(
        `INSERT INTO user_roles (user_id, role) VALUES ($1, $2::app_role)
         ON CONFLICT (user_id, role) DO NOTHING`,
        [userId, r]
      );
    }

    const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (rows.length === 0) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const user = await formatUser(rows[0]);
    res.json(user);
  } catch (err) {
    console.error("Set role error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/users/:id/ban ───────────────────────────────
const banSchema = z.object({
  hours: z.number().min(0),
});

router.post("/:id/ban", requireAuth, requireRole("admin"), validate(banSchema), async (req: Request, res: Response) => {
  try {
    const userId = req.params.id;
    const { hours } = req.body;

    if (hours === 0) {
      // Unban
      await pool.query(
        "UPDATE users SET banned_until = NULL, updated_at = NOW() WHERE id = $1",
        [userId]
      );
    } else {
      const bannedUntil = new Date(Date.now() + hours * 60 * 60 * 1000);
      await pool.query(
        "UPDATE users SET banned_until = $1, is_online = false, updated_at = NOW() WHERE id = $2",
        [bannedUntil.toISOString(), userId]
      );
      // Revoke all refresh tokens
      await revokeAllRefresh(userId);
    }

    const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (rows.length === 0) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const user = await formatUser(rows[0]);
    res.json(user);
  } catch (err) {
    console.error("Ban user error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── DELETE /api/users/:id ─────────────────────────────────
router.delete("/:id", requireAuth, requireRole("admin"), async (req: Request, res: Response) => {
  try {
    const userId = req.params.id;
    // Remove room memberships
    await pool.query("DELETE FROM room_members WHERE user_id = $1", [userId]);
    // Remove user roles
    await pool.query("DELETE FROM user_roles WHERE user_id = $1", [userId]);
    // Remove refresh tokens
    await pool.query("DELETE FROM refresh_tokens WHERE user_id = $1", [userId]);
    // Remove the user
    const { rowCount } = await pool.query("DELETE FROM users WHERE id = $1", [userId]);

    if (rowCount === 0) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/users/:id/mute ──────────────────────────────
const muteSchema = z.object({
  roomId: z.string().uuid(),
  minutes: z.number().min(0),
});

router.post("/:id/mute", requireAuth, requireRole("moderator", "admin"), validate(muteSchema), async (req: Request, res: Response) => {
  try {
    const userId = req.params.id;
    const { roomId, minutes } = req.body;

    if (minutes === 0) {
      // Unmute
      await pool.query(
        "DELETE FROM room_mutes WHERE user_id = $1 AND room_id = $2",
        [userId, roomId]
      );
    } else {
      const mutedUntil = new Date(Date.now() + minutes * 60 * 1000);
      await pool.query(
        `INSERT INTO room_mutes (user_id, room_id, muted_until, muted_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, room_id)
         DO UPDATE SET muted_until = $3, muted_by = $4`,
        [userId, roomId, mutedUntil.toISOString(), req.user!.sub]
      );
    }

    const { rows } = await pool.query("SELECT * FROM users WHERE id = $1", [userId]);
    if (rows.length === 0) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const user = await formatUser(rows[0]);
    res.json(user);
  } catch (err) {
    console.error("Mute user error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
