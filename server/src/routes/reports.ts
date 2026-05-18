import { Router, type Request, type Response } from "express";
import { z } from "zod";
import pool from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

// ─── Helper ─────────────────────────────────────────────────
function formatReport(row: any) {
  return {
    _id: row.id,
    messageId: row.message_id,
    roomId: row.room_id,
    reportedBy: row.reported_by,
    reportedUserId: row.reported_user_id,
    reason: row.reason,
    status: row.status,
    resolvedBy: row.resolved_by ?? null,
    resolvedAt: row.resolved_at?.toISOString?.() ?? row.resolved_at ?? null,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    reporterUsername: row.reporter_username ?? "Unknown",
    reportedUsername: row.reported_username ?? "Unknown",
    roomName: row.room_name ?? "room",
    messageContent: row.message_content ?? null,
    messageDeleted: row.message_deleted ?? false,
  };
}

// ─── GET /api/reports ──────────────────────────────────────
router.get("/", requireAuth, requireRole("moderator", "admin"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT rep.*,
              u1.username AS reporter_username,
              u2.username AS reported_username,
              ro.room_name AS room_name,
              m.message AS message_content,
              m.deleted AS message_deleted
       FROM reports rep
       INNER JOIN users u1 ON u1.id = rep.reported_by
       INNER JOIN users u2 ON u2.id = rep.reported_user_id
       INNER JOIN rooms ro ON ro.id = rep.room_id
       LEFT JOIN messages m ON m.id = rep.message_id
       ORDER BY rep.created_at DESC`
    );
    res.json(rows.map(formatReport));
  } catch (err) {
    console.error("List reports error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── GET /api/reports/open ─────────────────────────────────
router.get("/open", requireAuth, requireRole("moderator", "admin"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT rep.*,
              u1.username AS reporter_username,
              u2.username AS reported_username,
              ro.room_name AS room_name,
              m.message AS message_content,
              m.deleted AS message_deleted
       FROM reports rep
       INNER JOIN users u1 ON u1.id = rep.reported_by
       INNER JOIN users u2 ON u2.id = rep.reported_user_id
       INNER JOIN rooms ro ON ro.id = rep.room_id
       LEFT JOIN messages m ON m.id = rep.message_id
       WHERE rep.status = 'open'
       ORDER BY rep.created_at DESC`
    );
    res.json(rows.map(formatReport));
  } catch (err) {
    console.error("Open reports error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── POST /api/reports ─────────────────────────────────────
const createReportSchema = z.object({
  messageId: z.string().uuid(),
  roomId: z.string().uuid(),
  reportedUserId: z.string().uuid(),
  reason: z.string().min(1).max(500),
});

router.post("/", requireAuth, validate(createReportSchema), async (req: Request, res: Response) => {
  try {
    const { messageId, roomId, reportedUserId, reason } = req.body;
    const reportedBy = req.user!.sub;

    const { rows } = await pool.query(
      `INSERT INTO reports (message_id, room_id, reported_by, reported_user_id, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [messageId, roomId, reportedBy, reportedUserId, reason]
    );

    res.status(201).json(formatReport(rows[0]));
  } catch (err) {
    console.error("Create report error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── PATCH /api/reports/:id ────────────────────────────────
const resolveReportSchema = z.object({
  dismiss: z.boolean().default(false),
});

router.patch("/:id", requireAuth, requireRole("moderator", "admin"), validate(resolveReportSchema), async (req: Request, res: Response) => {
  try {
    const { dismiss } = req.body;
    const status = dismiss ? "dismissed" : "resolved";

    const { rows } = await pool.query(
      `UPDATE reports SET status = $1, resolved_by = $2, resolved_at = NOW()
       WHERE id = $3 RETURNING *`,
      [status, req.user!.sub, req.params.id]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: "Report not found" });
      return;
    }

    res.json(formatReport(rows[0]));
  } catch (err) {
    console.error("Resolve report error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
