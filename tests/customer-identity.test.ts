import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

import { customerIdentity } from "@/lib/customer/server";

describe("customerIdentity", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns a controlled 503 instead of throwing when production has no SESSION_SECRET", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("DEMO_DATA_DIR", path.join(os.tmpdir(), "clothes-customer-identity-test"));

    const result = await customerIdentity();

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(503);
  });

  it("creates an anonymous key once a valid secret is configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "0123456789abcdef0123456789abcdef");
    vi.stubEnv("DEMO_DATA_DIR", path.join(os.tmpdir(), "clothes-customer-identity-test"));

    const result = await customerIdentity();

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.key).toMatch(/^[a-f0-9]{64}$/);
      expect(result.newToken).toBeTruthy();
    }
  });
});
