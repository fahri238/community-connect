import { Router, type Request, type Response } from "express";
import { z } from "zod";
import pool from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

// ─── Helper ─────────────────────────────────────────────────
function formatRoom(row: any) {
  return {
    _id: row.id,
    roomName: row.room_name,
    description: row.description ?? "",
    createdBy: row.created_by,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

// ─── GET /api/rooms ─────────────────────────────────────────
router.get("/", requireAuth, async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT * FROM rooms ORDER BY created_at ASC");
    res.json(rows.map(formatRoom));
  } catch (err) {
    console.error("List rooms error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/rooms/search?q=... ───────────────────────────
router.get("/search", requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string ?? "").trim().toLowerCase();
    let rows: any[];
    if (!q) {
      ({ rows } = await pool.query("SELECT * FROM rooms ORDER BY room_name"));
    } else {
      ({ rows } = await pool.query(
        `SELECT * FROM rooms WHERE LOWER(room_name) LIKE $1 OR LOWER(description) LIKE $1 ORDER BY room_name`,
        [`%${q}%`]
      ));
    }
    res.json(rows.map(formatRoom));
  } catch (err) {
    console.error("Search rooms error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/rooms/for-user/:userId ───────────────────────
router.get("/for-user/:userId", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.* FROM rooms r
       INNER JOIN room_members rm ON rm.room_id = r.id
       WHERE rm.user_id = $1
       ORDER BY r.room_name`,
      [req.params.userId]
    );
    res.json(rows.map(formatRoom));
  } catch (err) {
    console.error("Rooms for user error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/rooms/available/:userId ──────────────────────
router.get("/available/:userId", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.* FROM rooms r
       WHERE r.id NOT IN (
         SELECT rm.room_id FROM room_members rm WHERE rm.user_id = $1
       )
       ORDER BY r.room_name`,
      [req.params.userId]
    );
    res.json(rows.map(formatRoom));
  } catch (err) {
    console.error("Available rooms error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/rooms/:id ────────────────────────────────────
router.get("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT * FROM rooms WHERE id = $1", [req.params.id]);
    if (rows.length === 0) {
      res.status(404).json({ error: "Room not found" });
      return;
    }
    res.json(formatRoom(rows[0]));
  } catch (err) {
    console.error("Get room error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/rooms ───────────────────────────────────────
const createRoomSchema = z.object({
  roomName: z.string().min(1).max(100),
  description: z.string().max(500).default(""),
});

router.post("/", requireAuth, requireRole("admin"), validate(createRoomSchema), async (req: Request, res: Response) => {
  try {
    const { roomName, description } = req.body;
    const userId = req.user!.sub;

    const { rows } = await pool.query(
      `INSERT INTO rooms (room_name, description, created_by)
       VALUES ($1, $2, $3) RETURNING *`,
      [roomName, description, userId]
    );

    // Creator auto-joins
    await pool.query(
      "INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)",
      [rows[0].id, userId]
    );

    res.status(201).json(formatRoom(rows[0]));
  } catch (err: any) {
    if (err.code === "23505") {
      res.status(409).json({ error: "Room name already exists" });
      return;
    }
    console.error("Create room error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── PATCH /api/rooms/:id ──────────────────────────────────
const updateRoomSchema = z.object({
  roomName: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
}).strict();

router.patch("/:id", requireAuth, requireRole("admin"), validate(updateRoomSchema), async (req: Request, res: Response) => {
  try {
    const sets: string[] = [];
    const vals: any[] = [];
    let idx = 1;

    if (req.body.roomName) {
      sets.push(`room_name = $${idx++}`);
      vals.push(req.body.roomName);
    }
    if (req.body.description !== undefined) {
      sets.push(`description = $${idx++}`);
      vals.push(req.body.description);
    }

    if (sets.length === 0) {
      res.status(400).json({ error: "No fields to update" });
      return;
    }

    sets.push(`updated_at = NOW()`);
    vals.push(req.params.id);

    const { rows } = await pool.query(
      `UPDATE rooms SET ${sets.join(", ")} WHERE id = $${idx} RETURNING *`,
      vals
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Room not found" });
      return;
    }

    res.json(formatRoom(rows[0]));
  } catch (err) {
    console.error("Update room error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── DELETE /api/rooms/:id ─────────────────────────────────
router.delete("/:id", requireAuth, requireRole("admin"), async (req: Request, res: Response) => {
  try {
    await pool.query("DELETE FROM room_members WHERE room_id = $1", [req.params.id]);
    await pool.query("DELETE FROM room_mutes WHERE room_id = $1", [req.params.id]);
    const { rowCount } = await pool.query("DELETE FROM rooms WHERE id = $1", [req.params.id]);

    if (rowCount === 0) {
      res.status(404).json({ error: "Room not found" });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Delete room error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/rooms/:id/members ────────────────────────────
router.get("/:id/members", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.* FROM users u
       INNER JOIN room_members rm ON rm.user_id = u.id
       WHERE rm.room_id = $1
       ORDER BY u.username`,
      [req.params.id]
    );

    // We need to format with roles + mutes
    const { getHighestRole } = await import("../auth.js");
    const formatted = await Promise.all(rows.map(async (row) => {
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
    }));

    res.json(formatted);
  } catch (err) {
    console.error("Room members error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/rooms/:id/is-member/:userId ──────────────────
router.get("/:id/is-member/:userId", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      "SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2",
      [req.params.id, req.params.userId]
    );
    res.json({ isMember: rows.length > 0 });
  } catch (err) {
    console.error("Is member error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/rooms/:id/join ──────────────────────────────
router.post("/:id/join", requireAuth, async (req: Request, res: Response) => {
  try {
    const roomId = req.params.id;
    const userId = req.user!.sub;

    await pool.query(
      `INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)
       ON CONFLICT (room_id, user_id) DO NOTHING`,
      [roomId, userId]
    );

    res.json({ success: true });
  } catch (err) {
    console.error("Join room error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/rooms/:id/leave ─────────────────────────────
router.post("/:id/leave", requireAuth, async (req: Request, res: Response) => {
  try {
    const roomId = req.params.id;
    const userId = req.body.userId ?? req.user!.sub;

    await pool.query(
      "DELETE FROM room_members WHERE room_id = $1 AND user_id = $2",
      [roomId, userId]
    );

    res.json({ success: true });
  } catch (err) {
    console.error("Leave room error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
