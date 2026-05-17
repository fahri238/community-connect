import jwt from "jsonwebtoken";
import crypto from "crypto";
import env from "./config.js";
import pool from "./db.js";

export interface AccessPayload {
  sub: string;       // user id (UUID)
  username: string;
  role: string;      // highest role
}

export interface RefreshPayload {
  sub: string;
  jti: string;       // token id for revocation
}

/**
 * Determine the highest role for a user from the user_roles table.
 * Priority: admin > moderator > user
 */
export async function getHighestRole(userId: string): Promise<string> {
  const { rows } = await pool.query(
    `SELECT role FROM user_roles WHERE user_id = $1`,
    [userId]
  );
  const roles = rows.map((r) => r.role as string);
  if (roles.includes("admin")) return "admin";
  if (roles.includes("moderator")) return "moderator";
  return "user";
}

/**
 * Issue a new access token (short-lived).
 */
export function signAccess(payload: AccessPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_ACCESS_EXPIRES });
}

/**
 * Issue a refresh token and persist it in the database.
 */
export async function signRefresh(userId: string): Promise<string> {
  const jti = crypto.randomUUID();

  // Parse refresh expiry to ms
  const expiresMs = parseDuration(env.JWT_REFRESH_EXPIRES);
  const expiresAt = new Date(Date.now() + expiresMs);

  const token = jwt.sign({ sub: userId, jti } as RefreshPayload, env.JWT_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES,
  });

  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)`,
    [userId, token, expiresAt.toISOString()]
  );

  return token;
}

/**
 * Verify an access token.
 */
export function verifyAccess(token: string): AccessPayload | null {
  try {
    return jwt.verify(token, env.JWT_SECRET) as AccessPayload;
  } catch {
    return null;
  }
}

/**
 * Verify a refresh token and check it exists in the database.
 * Returns the payload if valid, null otherwise.
 */
export async function verifyRefresh(token: string): Promise<RefreshPayload | null> {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as RefreshPayload;

    // Check existence in DB (not revoked)
    const { rows } = await pool.query(
      `SELECT id FROM refresh_tokens WHERE token = $1 AND expires_at > NOW()`,
      [token]
    );
    if (rows.length === 0) return null;

    return payload;
  } catch {
    return null;
  }
}

/**
 * Revoke a specific refresh token.
 */
export async function revokeRefresh(token: string): Promise<void> {
  await pool.query(`DELETE FROM refresh_tokens WHERE token = $1`, [token]);
}

/**
 * Revoke all refresh tokens for a user (e.g. on ban).
 */
export async function revokeAllRefresh(userId: string): Promise<void> {
  await pool.query(`DELETE FROM refresh_tokens WHERE user_id = $1`, [userId]);
}

function parseDuration(s: string): number {
  const match = s.match(/^(\d+)\s*(s|m|h|d)$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000; // default 7 days
  const n = parseInt(match[1], 10);
  switch (match[2]) {
    case "s": return n * 1000;
    case "m": return n * 60 * 1000;
    case "h": return n * 60 * 60 * 1000;
    case "d": return n * 24 * 60 * 60 * 1000;
    default:  return 7 * 24 * 60 * 60 * 1000;
  }
}
