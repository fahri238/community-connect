import { Router, type Request, type Response } from "express";
import { z } from "zod";
import pool from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

// ─── Helper ─────────────────────────────────────────────────
function formatMessage(row: any) {
  return {
    _id: row.id,
    roomId: row.room_id,
    senderId: row.sender_id,
    message: row.message,
    messageType: row.message_type ?? "text",
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    editedAt: row.edited_at?.toISOString?.() ?? row.edited_at ?? null,
    deleted: row.deleted ?? false,
    senderName: row.sender_name ?? null,
    senderAvatar: row.sender_avatar ?? null,
    roomName: row.room_name ?? null,
  };
}

// ─── GET /api/rooms/:roomId/messages ───────────────────────
router.get("/rooms/:roomId/messages", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM messages WHERE room_id = $1 ORDER BY created_at ASC",
      [req.params.roomId]
    );
    res.json(rows.map(formatMessage));
  } catch (err) {
    console.error("Get messages error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/rooms/:roomId/messages/search?q=... ──────────
router.get("/rooms/:roomId/messages/search", requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string ?? "").trim().toLowerCase();
    let rows: any[];
    if (!q) {
      ({ rows } = await pool.query(
        "SELECT * FROM messages WHERE room_id = $1 ORDER BY created_at ASC",
        [req.params.roomId]
      ));
    } else {
      ({ rows } = await pool.query(
        `SELECT * FROM messages
         WHERE room_id = $1 AND deleted = false AND LOWER(message) LIKE $2
         ORDER BY created_at ASC`,
        [req.params.roomId, `%${q}%`]
      ));
    }
    res.json(rows.map(formatMessage));
  } catch (err) {
    console.error("Search messages error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/rooms/:roomId/messages ──────────────────────
const sendMessageSchema = z.object({
  message: z.string().min(1).max(2000),
});

router.post("/rooms/:roomId/messages", requireAuth, validate(sendMessageSchema), async (req: Request, res: Response) => {
  try {
    const { message } = req.body;
    const roomId = req.params.roomId;
    const senderId = req.user!.sub;

    // Check if user is muted in this room
    const { rows: muteCheck } = await pool.query(
      "SELECT 1 FROM room_mutes WHERE user_id = $1 AND room_id = $2 AND muted_until > NOW()",
      [senderId, roomId]
    );
    if (muteCheck.length > 0) {
      res.status(403).json({ error: "You are muted in this room" });
      return;
    }

    const { rows } = await pool.query(
      `INSERT INTO messages (room_id, sender_id, message)
       VALUES ($1, $2, $3) RETURNING *`,
      [roomId, senderId, message]
    );

    res.status(201).json(formatMessage(rows[0]));
  } catch (err) {
    console.error("Send message error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── DELETE /api/messages/:id (soft-delete) ────────────────
router.delete("/messages/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    // Only moderators/admins can delete
    if (req.user!.role !== "admin" && req.user!.role !== "moderator") {
      res.status(403).json({ error: "Only moderators can delete messages" });
      return;
    }

    const { rows } = await pool.query(
      "UPDATE messages SET deleted = true WHERE id = $1 RETURNING *",
      [req.params.id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    res.json(formatMessage(rows[0]));
  } catch (err) {
    console.error("Delete message error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/messages/recent/:userId ──────────────────────
router.get("/messages/recent/:userId", requireAuth, async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string ?? "10", 10);
    const { rows } = await pool.query(
      `SELECT m.*, u.username AS sender_name, u.avatar AS sender_avatar, r.room_name AS room_name FROM messages m
       INNER JOIN room_members rm ON rm.room_id = m.room_id AND rm.user_id = $1
       INNER JOIN users u ON u.id = m.sender_id
       INNER JOIN rooms r ON r.id = m.room_id
       WHERE m.deleted = false
       ORDER BY m.created_at DESC
       LIMIT $2`,
      [req.params.userId, limit]
    );
    res.json(rows.map(formatMessage));
  } catch (err) {
    console.error("Recent messages error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/messages/total ───────────────────────────────
router.get("/messages/total", requireAuth, async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT COUNT(*)::int AS total FROM messages");
    res.json({ total: rows[0].total });
  } catch (err) {
    console.error("Total messages error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/messages/:id ─────────────────────────────────
router.get("/messages/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query("SELECT * FROM messages WHERE id = $1", [req.params.id]);
    if (rows.length === 0) {
      res.status(404).json({ error: "Message not found" });
      return;
    }
    res.json(formatMessage(rows[0]));
  } catch (err) {
    console.error("Get message error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
