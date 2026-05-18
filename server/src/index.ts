import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";
import rateLimit from "express-rate-limit";

import env from "./config.js";
import pool from "./db.js";

// Routes
import authRoutes from "./routes/auth.js";
import usersRoutes from "./routes/users.js";
import roomsRoutes from "./routes/rooms.js";
import messagesRoutes from "./routes/messages.js";
import reportsRoutes from "./routes/reports.js";
import moderationRoutes from "./routes/moderation.js";

// Socket
import { registerSocketHandlers } from "./socket/handler.js";

// ─── App Setup ──────────────────────────────────────────────
const app = express();
const server = http.createServer(app);

// ─── Socket.IO ──────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: env.CORS_ORIGIN,
    methods: ["GET", "POST"],
    credentials: true,
  },
});
registerSocketHandlers(io);

// Make io accessible to routes if needed
app.set("io", io);

// ─── Middleware ──────────────────────────────────────────────
app.use(cors({
  origin: env.CORS_ORIGIN,
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));

// Rate limiting for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50,
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/auth", authLimiter);

// ─── Routes ─────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/rooms", roomsRoutes);
app.use("/api", messagesRoutes);        // messages routes have mixed paths
app.use("/api/reports", reportsRoutes);
app.use("/api/moderation-logs", moderationRoutes);

// ─── Health check ───────────────────────────────────────────
app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected", timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: "error", database: "disconnected" });
  }
});

// ─── 404 fallback ───────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// ─── Global error handler ───────────────────────────────────
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// ─── Start ──────────────────────────────────────────────────
server.listen(env.PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║  🚀  Hubchat Server                         ║
║  📡  REST API:   http://localhost:${env.PORT}      ║
║  🔌  Socket.IO:  ws://localhost:${env.PORT}        ║
║  🌍  CORS:       ${env.CORS_ORIGIN.padEnd(25)} ║
║  📦  Env:        ${env.NODE_ENV.padEnd(25)} ║
╚══════════════════════════════════════════════╝
  `);
});

export { app, server, io };
