import { describe, expect, it } from "vitest";
import { inspectProductionEnvironment } from "../scripts/production-readiness.mjs";

const VALID_ENV = {
  NODE_ENV: "production" as const,
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key-value",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key-value",
  SESSION_SECRET: "test-session-secret-with-enough-length",
  CRON_SECRET: "test-cron-secret-with-enough-length",
};

describe("production readiness validation", () => {
  it("reports missing variable names without values", () => {
    const issues = inspectProductionEnvironment({ NODE_ENV: "production" });
    expect(issues).toEqual(expect.arrayContaining([
      "NEXT_PUBLIC_SUPABASE_URL: missing",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY: missing",
      "SUPABASE_SERVICE_ROLE_KEY: missing",
      "SESSION_SECRET: missing",
      "CRON_SECRET: missing",
    ]));
  });

  it("accepts a complete isolated configuration", () => {
    expect(inspectProductionEnvironment(VALID_ENV)).toEqual([]);
  });

  it("rejects placeholders, non-HTTPS URLs, weak secrets and demo passwords", () => {
    const issues = inspectProductionEnvironment({
      ...VALID_ENV,
      NEXT_PUBLIC_SUPABASE_URL: "http://project.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "your-service-role-key",
      SESSION_SECRET: "short",
      ADMIN_DEMO_PASSWORD: "demo-only",
    });

    expect(issues).toEqual(expect.arrayContaining([
      "NEXT_PUBLIC_SUPABASE_URL: HTTPS required",
      "SUPABASE_SERVICE_ROLE_KEY: placeholder",
      "SESSION_SECRET: must be at least 16 characters",
      "ADMIN_DEMO_PASSWORD: must be unset in production",
    ]));
  });
});
