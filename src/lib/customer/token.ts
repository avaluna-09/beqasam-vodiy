import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getSessionSecret } from "@/lib/security/secrets";

/**
 * Pure signed-token helpers for anonymous customer lists.
 *
 * The browser only receives an httpOnly cookie with this opaque token. The
 * value stored in the database is a SHA-256 digest of the random key inside
 * the token, so neither the cookie nor the client ever exposes the storage
 * key. No secrets are embedded in client bundles.
 */

export const CUSTOMER_COOKIE = "clothes_customer_key";
export const CUSTOMER_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 365;
const TOKEN_VERSION = 1;

export interface CustomerTokenPayload {
  v: number;
  k: string;
  iat: number;
  exp: number;
}

function sign(encoded: string, secret: string): string {
  return createHmac("sha256", secret).update(encoded).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Create a new anonymous customer token. Used only when no valid cookie exists. */
export function createCustomerToken(secret = getSessionSecret(), nowMs = Date.now()): string {
  const issuedAt = Math.floor(nowMs / 1000);
  const payload: CustomerTokenPayload = {
    v: TOKEN_VERSION,
    k: randomBytes(24).toString("base64url"),
    iat: issuedAt,
    exp: issuedAt + CUSTOMER_TOKEN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded, secret)}`;
}

/** Verify signature, structure and expiry. Malformed or expired tokens are ignored. */
export function verifyCustomerToken(
  token: string | null | undefined,
  secret = getSessionSecret(),
  nowMs = Date.now()
): CustomerTokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;
  if (!safeEqual(sign(encoded, secret), signature)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as unknown;
    if (!payload || typeof payload !== "object") return null;
    const candidate = payload as Partial<CustomerTokenPayload>;
    const now = Math.floor(nowMs / 1000);
    if (
      candidate.v !== TOKEN_VERSION ||
      typeof candidate.k !== "string" ||
      candidate.k.length < 20 ||
      !/^[A-Za-z0-9_-]+$/.test(candidate.k) ||
      !Number.isInteger(candidate.iat) ||
      !Number.isInteger(candidate.exp) ||
      candidate.iat! > now + 60 ||
      candidate.exp! <= now
    ) {
      return null;
    }
    return candidate as CustomerTokenPayload;
  } catch {
    return null;
  }
}

/** Stable storage key derived from a verified token. Null for invalid cookies. */
export function customerKeyFromToken(
  token: string | null | undefined,
  secret = getSessionSecret(),
  nowMs = Date.now()
): string | null {
  const payload = verifyCustomerToken(token, secret, nowMs);
  return payload ? customerKeyFromPayload(payload) : null;
}

export function customerKeyFromPayload(payload: CustomerTokenPayload): string {
  return createHash("sha256").update(payload.k).digest("hex");
}
