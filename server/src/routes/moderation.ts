import { Router, type Request, type Response } from "express";
import { z } from "zod";
import pool from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

// ─── Helper ─────────────────────────────────────────────────
function formatLog(row: any) {
  return {
    _id: row.id,
    moderatorId: row.moderator_id,
    targetUserId: row.target_user_id ?? null,
    roomId: row.room_id ?? null,
    actionType: row.action_type,
    reason: row.reason ?? "",
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    moderatorName: row.moderator_name ?? "Unknown",
    targetUsername: row.target_username ?? null,
    roomName: row.room_name ?? null,
  };
}

// ─── GET /api/moderation-logs ──────────────────────────────
router.get("/", requireAuth, requireRole("moderator", "admin"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT ml.*,
              u1.username AS moderator_name,
              u2.username AS target_username,
              r.room_name AS room_name
       FROM moderation_logs ml
       INNER JOIN users u1 ON u1.id = ml.moderator_id
       LEFT JOIN users u2 ON u2.id = ml.target_user_id
       LEFT JOIN rooms r ON r.id = ml.room_id
       ORDER BY ml.created_at DESC LIMIT 200`
    );
    res.json(rows.map(formatLog));
  } catch (err) {
    console.error("List moderation logs error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/moderation-logs ─────────────────────────────
const createLogSchema = z.object({
  actionType: z.string().min(1),
  targetUserId: z.string().uuid().optional().nullable(),
  roomId: z.string().uuid().optional().nullable(),
  reason: z.string().max(500).default(""),
});

router.post("/", requireAuth, requireRole("moderator", "admin"), validate(createLogSchema), async (req: Request, res: Response) => {
  try {
    const { actionType, targetUserId, roomId, reason } = req.body;
    const moderatorId = req.user!.sub;

    const { rows } = await pool.query(
      `INSERT INTO moderation_logs (moderator_id, target_user_id, room_id, action_type, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [moderatorId, targetUserId ?? null, roomId ?? null, actionType, reason]
    );

    res.status(201).json(formatLog(rows[0]));
  } catch (err) {
    console.error("Create moderation log error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── DELETE /api/moderation-logs/:id ───────────────────────
router.delete("/:id", requireAuth, requireRole("admin"), async (req: Request, res: Response) => {
  try {
    const { rowCount } = await pool.query(
      "DELETE FROM moderation_logs WHERE id = $1",
      [req.params.id]
    );
    if (rowCount === 0) {
      res.status(404).json({ error: "Log not found" });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Delete moderation log error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
