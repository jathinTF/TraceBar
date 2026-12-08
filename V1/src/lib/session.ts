import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE_NAME = "tracebar_session";

/** Default dev secret; set SESSION_SECRET in production (min 16 chars). */
const DEV_FALLBACK_SECRET = "tracebar-dev-session-secret";

type SessionPayload = {
  uid: string;
  exp: number;
};

type PasswordResetPayload = {
  typ: "pwdreset";
  uid: string;
  exp: number;
};

/** HMAC signing secret for sessions and short-lived admin tokens. */
export function getSigningSecret(): string {
  const s = process.env.SESSION_SECRET?.trim();
  if (s && s.length >= 16) {
    return s;
  }
  if (process.env.NODE_ENV !== "production") {
    return DEV_FALLBACK_SECRET;
  }
  throw new Error("SESSION_SECRET is required in production (min 16 characters).");
}

export function createSessionToken(userId: string, maxAgeSec: number): string {
  const exp = Math.floor(Date.now() / 1000) + maxAgeSec;
  const payload: SessionPayload = { uid: userId, exp };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function parseSessionToken(token: string): SessionPayload | null {
  const dot = token.indexOf(".");
  if (dot <= 0) {
    return null;
  }
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig) {
    return null;
  }
  const expected = createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }
  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
  } catch {
    return null;
  }
  if (typeof payload.uid !== "string" || typeof payload.exp !== "number") {
    return null;
  }
  if ("typ" in payload) {
    return null;
  }
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return payload;
}

/** Signed token issued after email OTP verification; used only to set a new password. */
export function createPasswordResetToken(userId: string, maxAgeSec: number): string {
  const exp = Math.floor(Date.now() / 1000) + maxAgeSec;
  const payload: PasswordResetPayload = { typ: "pwdreset", uid: userId, exp };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function parsePasswordResetToken(token: string): { uid: string } | null {
  const dot = token.indexOf(".");
  if (dot <= 0) {
    return null;
  }
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig) {
    return null;
  }
  const expected = createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }
  let payload: PasswordResetPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as PasswordResetPayload;
  } catch {
    return null;
  }
  if (payload.typ !== "pwdreset" || typeof payload.uid !== "string" || typeof payload.exp !== "number") {
    return null;
  }
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return { uid: payload.uid };
}
