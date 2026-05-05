// Pretend JWT (base64url payload). Real backend would sign with a secret.
import type { Role } from "@/data/mockDb";

export interface JwtPayload {
  sub: string;
  username: string;
  role: Role;
  iat: number;
  exp: number;
}

const SECRET = "lovable-mock-secret";

function b64(s: string) {
  return btoa(unescape(encodeURIComponent(s))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromB64(s: string) {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  return decodeURIComponent(escape(atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"))));
}

export function sign(payload: Omit<JwtPayload, "iat" | "exp">, ttlSeconds = 60 * 60 * 24 * 7) {
  const iat = Math.floor(Date.now() / 1000);
  const full: JwtPayload = { ...payload, iat, exp: iat + ttlSeconds };
  const header = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify(full));
  const sig = b64(`${header}.${body}.${SECRET}`).slice(0, 32);
  return `${header}.${body}.${sig}`;
}

export function verify(token: string): JwtPayload | null {
  try {
    const [, body] = token.split(".");
    const payload = JSON.parse(fromB64(body)) as JwtPayload;
    if (payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
