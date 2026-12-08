/** Shared constants and validation for passwordless order tracking access. */

export const ORDER_ACCESS_COOKIE = "clothes_order_access";
export const ORDER_ACCESS_COOKIE_PATH = "/api/order/track";
export const ORDER_ACCESS_TTL_SECONDS = 30 * 60;

/** Order access tokens are unguessable UUID-like values generated server-side. */
const TOKEN_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

export function isValidOrderAccessToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value.trim());
}
