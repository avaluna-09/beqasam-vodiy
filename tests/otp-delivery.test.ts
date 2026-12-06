import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({
  isSupabaseConfigured: () => false,
  isDemoStorageAllowed: () => process.env.NODE_ENV !== "production",
}));

import { deliverOtp } from "@/lib/chat/otp";

describe("demo OTP delivery gate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("never exposes a demo code in a public production build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_DATA_DIR", "");

    await expect(deliverOtp("+998901234567", "123456")).resolves.toEqual({
      ok: false,
      error: "otp_delivery_not_configured",
    });
  });

  it("does not expose a demo code in production even with an isolated data directory", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_DATA_DIR", "/tmp/clothes-qa-data");

    await expect(deliverOtp("+998901234567", "123456")).resolves.toEqual({
      ok: false,
      error: "otp_delivery_not_configured",
    });
  });

  it("exposes a demo code in local development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEMO_DATA_DIR", "");

    await expect(deliverOtp("+998901234567", "123456")).resolves.toEqual({
      ok: true,
      devCode: "123456",
    });
  });
});
