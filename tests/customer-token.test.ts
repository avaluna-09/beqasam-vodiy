import { describe, expect, it } from "vitest";
import {
  createCustomerToken,
  customerKeyFromToken,
  verifyCustomerToken,
} from "@/lib/customer/token";

const SECRET = "unit-test-session-secret";
const NOW = 1_700_000_000_000;

describe("signed anonymous customer cookie", () => {
  it("verifies a fresh token and derives a stable, opaque storage key", () => {
    const token = createCustomerToken(SECRET, NOW);
    const payload = verifyCustomerToken(token, SECRET, NOW);
    expect(payload).not.toBeNull();
    expect(payload?.v).toBe(1);
    expect(payload?.iat).toBe(Math.floor(NOW / 1000));
    const key = customerKeyFromToken(token, SECRET, NOW);
    expect(key).toMatch(/^[a-f0-9]{64}$/);
    expect(customerKeyFromToken(token, SECRET, NOW + 60_000)).toBe(key);
  });

  it("creates distinct anonymous keys for separate tokens", () => {
    const first = createCustomerToken(SECRET, NOW);
    const second = createCustomerToken(SECRET, NOW);
    expect(customerKeyFromToken(first, SECRET, NOW)).not.toBe(
      customerKeyFromToken(second, SECRET, NOW)
    );
  });

  it("rejects tampering, a different secret and malformed values", () => {
    const token = createCustomerToken(SECRET, NOW);
    const [encoded, signature] = token.split(".");
    const tampered = `${encoded}.${signature.slice(0, -1)}${signature.endsWith("a") ? "b" : "a"}`;
    expect(verifyCustomerToken(tampered, SECRET, NOW)).toBeNull();
    expect(verifyCustomerToken(token, "a-completely-different-secret", NOW)).toBeNull();
    expect(verifyCustomerToken("not-a-token", SECRET, NOW)).toBeNull();
    expect(verifyCustomerToken("", SECRET, NOW)).toBeNull();
    expect(verifyCustomerToken(undefined, SECRET, NOW)).toBeNull();
    expect(customerKeyFromToken(null, SECRET, NOW)).toBeNull();
  });

  it("ignores expired and future-issued tokens", () => {
    const token = createCustomerToken(SECRET, NOW);
    const yearMs = 366 * 24 * 60 * 60 * 1000;
    expect(verifyCustomerToken(token, SECRET, NOW + yearMs)).toBeNull();
    expect(verifyCustomerToken(token, SECRET, NOW - 5 * 60 * 1000)).toBeNull();
  });
});
