// Seed script — creates demo users & rooms matching the mock data
import bcrypt from "bcrypt";
import pool from "./db.js";

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Check if already seeded
    const { rows: existing } = await client.query("SELECT id FROM users LIMIT 1");
    if (existing.length > 0) {
      console.log("ℹ️  Database already has data — skipping seed.");
      await client.query("COMMIT");
      return;
    }

    const rounds = 10;

    // 1. Create users
    const users = [
      { username: "admin",     email: "admin@chat.com", password: await bcrypt.hash("admin123", rounds), avatar: "A" },
      { username: "moderator", email: "mod@chat.com",   password: await bcrypt.hash("mod123",   rounds), avatar: "M" },
      { username: "fahri",     email: "user@chat.com",  password: await bcrypt.hash("user123",  rounds), avatar: "F" },
      { username: "aria",      email: "aria@chat.com",  password: await bcrypt.hash("aria123",  rounds), avatar: "A" },
    ];

    const userIds: string[] = [];
    for (const u of users) {
      const { rows } = await client.query(
        `INSERT INTO users (username, email, password, avatar)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [u.username, u.email, u.password, u.avatar]
      );
      userIds.push(rows[0].id);
    }

    // 2. Assign roles via user_roles table
    const roles: Array<{ idx: number; role: string }> = [
      { idx: 0, role: "admin" },
      { idx: 0, role: "moderator" },
      { idx: 0, role: "user" },
      { idx: 1, role: "moderator" },
      { idx: 1, role: "user" },
      { idx: 2, role: "user" },
      { idx: 3, role: "user" },
    ];

    for (const r of roles) {
      await client.query(
        `INSERT INTO user_roles (user_id, role) VALUES ($1, $2::app_role)`,
        [userIds[r.idx], r.role]
      );
    }

    // 3. Create rooms
    const rooms = [
      { name: "general",  desc: "Welcome lounge for the whole community" },
      { name: "frontend", desc: "React, Tailwind, design systems" },
      { name: "backend",  desc: "Node, Express, databases & APIs" },
      { name: "random",   desc: "Off-topic chatter" },
    ];

    const roomIds: string[] = [];
    for (const r of rooms) {
      const { rows } = await client.query(
        `INSERT INTO rooms (room_name, description, created_by)
         VALUES ($1, $2, $3) RETURNING id`,
        [r.name, r.desc, userIds[0]] // admin creates all rooms
      );
      roomIds.push(rows[0].id);
    }

    // 4. Join all users to all rooms
    for (const rid of roomIds) {
      for (const uid of userIds) {
        await client.query(
          `INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)`,
          [rid, uid]
        );
      }
    }

    // 5. Seed some messages
    const msgs = [
      { room: 0, user: 0, msg: "Welcome to the community! 🎉" },
      { room: 0, user: 3, msg: "Hey everyone, glad to be here!" },
      { room: 1, user: 2, msg: "Anyone using Tailwind v3 with shadcn?" },
      { room: 2, user: 1, msg: "Express + Socket.IO is a great combo for realtime apps." },
    ];

    for (const m of msgs) {
      await client.query(
        `INSERT INTO messages (room_id, sender_id, message) VALUES ($1, $2, $3)`,
        [roomIds[m.room], userIds[m.user], m.msg]
      );
    }

    await client.query("COMMIT");
    console.log("✅ Seed completed successfully!");
    console.log("   Users created:", users.map((u) => u.email).join(", "));
    console.log("   Rooms created:", rooms.map((r) => r.name).join(", "));
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Seed failed:", err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
