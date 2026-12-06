import { describe, expect, it } from "vitest";
import { isValidOrderAccessToken } from "@/lib/order/access";

describe("order access token validation", () => {
  it("accepts real UUID-like tokens", () => {
    expect(isValidOrderAccessToken("mwv4qlkx-kxq0mabppziwmqk2")).toBe(true);
    expect(isValidOrderAccessToken("  abc12345  ")).toBe(true);
  });

  it("rejects empty, short or malformed values", () => {
    expect(isValidOrderAccessToken("")).toBe(false);
    expect(isValidOrderAccessToken("abc")).toBe(false);
    expect(isValidOrderAccessToken("../etc/passwd")).toBe(false);
    expect(isValidOrderAccessToken(undefined)).toBe(false);
  });
});
