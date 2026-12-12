import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SUPABASE_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

function clearSupabaseEnvironment() {
  for (const name of SUPABASE_ENV) vi.stubEnv(name, "");
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("NEXT_PHASE", "");
  vi.stubEnv("DEMO_DATA_DIR", "");
  clearSupabaseEnvironment();
});

afterEach(() => {
  vi.doUnmock("@/lib/db/supabase-store");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("production data backend safety", () => {
  it("fails closed for orders and chats when Supabase credentials are absent", async () => {
    const dataRoot = path.join(process.cwd(), ".data");
    fs.mkdirSync(dataRoot, { recursive: true });
    const dataDir = fs.mkdtempSync(path.join(dataRoot, "beqasam-prod-no-demo-"));
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_DATA_DIR", dataDir);

    const db = await import("@/lib/db");
    const chat = await import("@/lib/chat/store");

    try {
      expect(() => db.getStore()).toThrow(db.SupabaseConfigurationError);
      expect(() => chat.getChatStore()).toThrow(db.SupabaseConfigurationError);
      const { POST } = await import("@/app/api/checkout/route");
      const response = await POST(new NextRequest("http://localhost/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customer_name: "Production Safety",
          customer_phone: "+998901234567",
          delivery_region: "tashkent-city",
          delivery_city: "Ташкент",
          delivery_address: "Тестовая улица, 1",
          delivery_type: "pickup",
          customer_comment: null,
          payment_preference: "on_confirmation",
          privacy_agreed: true,
          locale: "ru",
          idempotency_key: "production-safety-check",
          website: "",
          items: [{ variant_id: "variant-test", quantity: 1 }],
        }),
      }));
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "store_unavailable" });
      expect(fs.readdirSync(dataDir)).toEqual([]);
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  }, 30_000);

  it("rejects partial Supabase configuration and reports names only", async () => {
    const secretLikeTestValue = "unit-test-value-must-not-appear-in-errors";
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", secretLikeTestValue);

    const { getStore, SupabaseConfigurationError } = await import("@/lib/db");
    let caught: unknown;
    try {
      getStore();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(SupabaseConfigurationError);
    expect((caught as Error).message).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect((caught as Error).message).not.toContain(secretLikeTestValue);
  }, 15_000);

  it("does not replace a failing Supabase operation with demo storage", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "unit-test-anon-key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-role-key");
    vi.doMock("@/lib/db/supabase-store", () => ({
      SupabaseRepository: class {
        readonly mode = "supabase" as const;
        async listCategories() {
          throw new Error("simulated Supabase outage");
        }
      },
    }));

    const { getStore } = await import("@/lib/db");
    const store = getStore();

    expect(store.mode).toBe("supabase");
    await expect(store.listCategories()).rejects.toThrow("simulated Supabase outage");
    expect(getStore()).toBe(store);
    expect(getStore().mode).toBe("supabase");
  }, 15_000);

  it("keeps demo storage available only in explicit local or test modes", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const db = await import("@/lib/db");
    const chat = await import("@/lib/chat/store");

    expect(db.isDemoStorageAllowed()).toBe(true);
    expect(db.getStore().mode).toBe("demo");
    expect(chat.getChatStore().mode).toBe("demo");

    vi.resetModules();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "must-not-connect-from-tests");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "must-not-connect-from-tests");
    const isolatedDb = await import("@/lib/db");
    expect(isolatedDb.isSupabaseConfigured()).toBe(false);
    expect(isolatedDb.getStore().mode).toBe("demo");
  }, 15_000);

  it("never returns the tracking lookup token from demo order storage", async () => {
    const dataRoot = path.join(process.cwd(), ".data");
    fs.mkdirSync(dataRoot, { recursive: true });
    const dataDir = fs.mkdtempSync(path.join(dataRoot, "beqasam-order-token-"));
    const token = "12345678-1234-4234-8234-123456789abc";
    fs.writeFileSync(path.join(dataDir, "demo-db.json"), JSON.stringify({
      orders: [{ id: "order-test", access_token: token }],
    }));
    vi.stubEnv("DEMO_DATA_DIR", dataDir);

    try {
      const { DemoRepository } = await import("@/lib/db/demo-store");
      const order = await new DemoRepository().getOrderByAccessToken(token);

      expect(order?.id).toBe("order-test");
      expect(order).not.toHaveProperty("access_token");
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  }, 15_000);

  it("distinguishes build-time data from production runtime", async () => {
    const runtime = await import("@/lib/db/runtime");

    expect(runtime.getDataRuntimeMode({ NODE_ENV: "production", NEXT_PHASE: "phase-production-build" })).toBe("build");
    expect(runtime.getDataRuntimeMode({ NODE_ENV: "production" })).toBe("production");
    expect(runtime.resolveDataBackend({ NODE_ENV: "production", NEXT_PHASE: "phase-production-build" })).toEqual({ kind: "demo" });
    expect(() => runtime.resolveDataBackend({ NODE_ENV: "production" })).toThrow(runtime.SupabaseConfigurationError);
  }, 15_000);

  it("keeps demo admin authentication disabled in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_DEMO_PASSWORD", "unit-test-demo-password");
    const auth = await import("@/lib/admin/auth");

    expect(auth.checkDemoPassword("unit-test-demo-password")).toBe(false);
    await expect(auth.setDemoAdminCookie()).rejects.toThrow(/disabled in production/i);
  }, 30_000);
});
