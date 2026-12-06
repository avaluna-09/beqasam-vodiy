import "server-only";

/**
 * Central server-side secret access.
 *
 * Development fallbacks exist only so local demo mode works out of the box.
 * Production deployments must provide SESSION_SECRET explicitly — an absent
 * secret must never silently downgrade to a known value.
 */

const DEV_SESSION_SECRET = "clothes-local-development-secret-change-me";

export function getSessionSecret(): string {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required in production (at least 16 characters)");
  }
  return DEV_SESSION_SECRET;
}

export function getOtpSecret(): string {
  const value = process.env.CHAT_OTP_SECRET;
  if (value && value.length >= 16) return value;
  return getSessionSecret();
}
