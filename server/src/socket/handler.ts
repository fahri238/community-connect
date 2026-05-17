import type { Server } from "socket.io";
import { verifyAccess } from "../auth.js";
import pool from "../db.js";

/**
 * Register Socket.IO event handlers.
 * Authenticates via JWT on handshake, then manages room-based events.
 */
export function registerSocketHandlers(io: Server) {
  // ─── Auth middleware ────────────────────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error("Authentication required"));
    }
    const payload = verifyAccess(token);
    if (!payload) {
      return next(new Error("Invalid or expired token"));
    }
    // Attach user info to socket
    (socket as any).user = payload;
    next();
  });

  io.on("connection", (socket) => {
    const user = (socket as any).user as { sub: string; username: string; role: string };
    console.log(`🔌 Socket connected: ${user.username} (${user.sub})`);

    // Set user online
    pool.query("UPDATE users SET is_online = true WHERE id = $1", [user.sub]).catch(console.error);

    // Broadcast presence
    io.emit("presence", { userId: user.sub, username: user.username, online: true });

    // ─── join_room ────────────────────────────────────────────
    socket.on("join_room", (data: { roomId: string }) => {
      socket.join(data.roomId);
      socket.to(data.roomId).emit("user_joined", {
        roomId: data.roomId,
        userId: user.sub,
        username: user.username,
      });
    });

    // ─── leave_room ───────────────────────────────────────────
    socket.on("leave_room", (data: { roomId: string }) => {
      socket.leave(data.roomId);
      socket.to(data.roomId).emit("user_left", {
        roomId: data.roomId,
        userId: user.sub,
        username: user.username,
      });
    });

    // ─── send_message ─────────────────────────────────────────
    socket.on("send_message", (msg: any) => {
      // Broadcast to all in the room (including sender for confirmation)
      io.in(msg.roomId).emit("receive_message", msg);
    });

    // ─── typing / stop_typing ─────────────────────────────────
    socket.on("typing", (data: { roomId: string }) => {
      socket.to(data.roomId).emit("typing", {
        roomId: data.roomId,
        userId: user.sub,
        username: user.username,
      });
    });

    socket.on("stop_typing", (data: { roomId: string }) => {
      socket.to(data.roomId).emit("stop_typing", {
        roomId: data.roomId,
        userId: user.sub,
        username: user.username,
      });
    });

    // ─── message_deleted ──────────────────────────────────────
    socket.on("message_deleted", (data: { messageId: string; roomId: string }) => {
      io.in(data.roomId).emit("message_deleted", data);
    });

    // ─── mute_user ────────────────────────────────────────────
    socket.on("mute_user", (data: { userId: string; roomId: string; unmute?: boolean }) => {
      io.in(data.roomId).emit("mute_user", data);
    });

    // ─── kick_user ────────────────────────────────────────────
    socket.on("kick_user", (data: { userId: string; roomId: string }) => {
      io.in(data.roomId).emit("kick_user", data);
    });

    // ─── ban_user ─────────────────────────────────────────────
    socket.on("ban_user", (data: { userId: string }) => {
      io.emit("ban_user", data);
    });

    // ─── report_message ───────────────────────────────────────
    socket.on("report_message", (data: { messageId: string; roomId: string }) => {
      // Notify moderators — broadcast to all connected sockets
      io.emit("report_message", data);
    });

    // ─── role_changed ─────────────────────────────────────────
    socket.on("role_changed", (data: { userId: string; newRole: string }) => {
      io.emit("role_changed", data);
    });

    // ─── disconnect ───────────────────────────────────────────
    socket.on("disconnect", () => {
      console.log(`🔌 Socket disconnected: ${user.username}`);
      pool.query("UPDATE users SET is_online = false WHERE id = $1", [user.sub]).catch(console.error);
      io.emit("presence", { userId: user.sub, username: user.username, online: false });
    });
  });
}
