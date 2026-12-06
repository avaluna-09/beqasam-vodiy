import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getSessionSecret } from "@/lib/security/secrets";

/**
 * Signed guest session for customer chat.
 *
 * The browser only ever receives an httpOnly cookie containing an opaque,
 * HMAC-signed token. The actual session id is never sent to chat APIs and is
 * stored in the database as a SHA-256 hash. A phone number alone is NOT an
 * authorization credential: restoring a chat on another device requires OTP.
 */

export const CHAT_COOKIE = "clothes_chat_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 365;

interface SessionPayload {
  sid: string;
  iat: number;
  exp: number;
}

function sign(payload: string): string {
  return createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function hashSessionId(sessionId: string): string {
  return createHash("sha256").update(sessionId).digest("hex");
}

export function createChatSession(): {
  token: string;
  sessionId: string;
  sessionHash: string;
} {
  const sessionId = randomBytes(32).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sid: sessionId,
    iat: now,
    exp: now + SESSION_TTL_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return {
    token: `${encoded}.${sign(encoded)}`,
    sessionId,
    sessionHash: hashSessionId(sessionId),
  };
}

export function verifyChatToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!safeEqual(sign(encoded), signature)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!payload.sid || typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getChatSession(): Promise<{
  token: string;
  sessionId: string;
  sessionHash: string;
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CHAT_COOKIE)?.value;
  const payload = verifyChatToken(token);
  if (!payload || !token) return null;
  return {
    token,
    sessionId: payload.sid,
    sessionHash: hashSessionId(payload.sid),
  };
}

export function chatSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  };
}
