import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let dataDir: string;

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "clothes-track-route-"));
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DEMO_DATA_DIR", dataDir);
});

afterEach(() => {
  vi.doUnmock("next/headers");
  vi.resetModules();
  vi.unstubAllEnvs();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("GET /api/order/track", () => {
  it("returns only the authorized order projection for the httpOnly cookie", async () => {
    const { DemoRepository } = await import("@/lib/db/demo-store");
    const store = new DemoRepository();
    const product = await store.getProductBySlug("silk-slip-dress");
    const result = await store.createOrder({
      customer_name: "Track Route Test",
      customer_phone: "+998901234567",
      delivery_region: "tashkent-city",
      delivery_city: "Ташкент",
      delivery_address: "Private test address",
      delivery_type: "pickup",
      customer_comment: "Private test comment",
      payment_preference: "on_confirmation",
      locale: "ru",
      idempotency_key: `track-route-${Date.now()}`,
      items: [{ variant_id: product!.variants![0].id, quantity: 1 }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const token = result.order.access_token!;
    vi.doMock("next/headers", () => ({
      cookies: async () => ({
        get: (name: string) => name === "clothes_order_access" ? { value: token } : undefined,
      }),
    }));
    const { GET } = await import("@/app/api/order/track/route");

    const response = await GET();
    const body = await response.json();
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(body.order.order_number).toBe(result.order.order_number);
    expect(body.order.items[0].product_name_snapshot).toBe(product!.name_ru);
    expect(serialized).not.toContain(token);
    for (const field of ["customer_phone", "delivery_address", "customer_comment", "internal_notes", "access_token"]) {
      expect(body.order).not.toHaveProperty(field);
    }
    expect(body.history[0]).not.toHaveProperty("note");
    expect(body.history[0]).not.toHaveProperty("actor_name");
  }, 15_000);

  it("returns no order for a missing or invalid cookie", async () => {
    vi.doMock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
    const { GET } = await import("@/app/api/order/track/route");

    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ order: null, history: [] });
  });
});
