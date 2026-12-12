import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/telegram/notify", () => ({
  sendOrderNotification: async () => ({ ok: true, skipped: true }),
}));

/**
 * Server-side guarantees for a direct POST to /api/checkout (no browser
 * limits, no client-side clamping). These mirror the Supabase place_order RPC.
 */

let tmpDir: string;
let requestNo = 0;

type ApiBody = Record<string, unknown>;

function body(items: { variant_id: string; quantity: number }[]): ApiBody {
  return {
    customer_name: "Проверка Склада",
    customer_phone: "+998901234567",
    delivery_region: "tashkent-city",
    delivery_city: "Ташкент",
    delivery_address: "ул. Тестовая, 1",
    delivery_type: "pickup",
    customer_comment: null,
    payment_preference: "on_confirmation",
    privacy_agreed: true,
    locale: "ru",
    website: "",
    idempotency_key: `direct-${Math.random().toString(36).slice(2)}-${Date.now()}`,
    items,
  };
}

async function post(payload: ApiBody) {
  const { POST } = await import("@/app/api/checkout/route");
  requestNo += 1;
  return POST(
    new NextRequest("http://localhost/api/checkout", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": `203.0.113.${(requestNo % 200) + 1}`,
      },
      body: JSON.stringify(payload),
    })
  );
}

async function loadModules() {
  vi.resetModules();
  const store = await import("@/lib/db/demo-store");
  // The route and the assertions below must share one module instance so they
  // observe the same file-backed demo database.
  await import("@/app/api/checkout/route");
  return { store: new store.DemoRepository() };
}

async function stockOf(variantId: string): Promise<number> {
  const { store } = await loadModules();
  const snapshots = await store.getVariantSnapshots([variantId]);
  return snapshots[0]?.stock ?? -1;
}

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "clothes-api-guard-"));
  process.env.DEMO_DATA_DIR = tmpDir;
  requestNo = 0;
});

afterEach(() => {
  delete process.env.DEMO_DATA_DIR;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("direct /api/checkout stock protection", () => {
  it("rejects a quantity above stock without creating an order or reservation", async () => {
    const { store } = await loadModules();
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    const before = variant.stock_quantity;

    const response = await post(body([{ variant_id: variant.id, quantity: before + 1 }]));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "unavailable" });

    expect(await store.adminListOrders()).toHaveLength(0);
    expect(await stockOf(variant.id)).toBe(before);
    expect(await store.getInventoryReservations("none")).toEqual([]);
  }, 30_000);

  it("aggregates repeated variant lines before checking stock", async () => {
    const { store } = await loadModules();
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    await store.replaceVariants(product!.id, [
      {
        sku: variant.sku,
        size: variant.size,
        color_name: variant.color_name,
        color_hex: variant.color_hex,
        stock_quantity: 3,
      },
    ]);
    const updated = await store.adminGetProduct(product!.id);
    const id = updated!.variants![0].id;

    // 2 + 2 would pass an un-aggregated 3-unit stock check and oversell by 1.
    const response = await post(body([
      { variant_id: id, quantity: 2 },
      { variant_id: id, quantity: 2 },
    ]));
    expect(response.status).toBe(409);
    expect(await store.adminListOrders()).toHaveLength(0);
    expect(await stockOf(id)).toBe(3);

    const tooMany = await post(body([
      { variant_id: id, quantity: 11 },
      { variant_id: id, quantity: 11 },
    ]));
    expect(tooMany.status).toBe(400);
    expect(await store.adminListOrders()).toHaveLength(0);
    expect(await stockOf(id)).toBe(3);
  });

  it("creates no partial order when only one line has insufficient stock", async () => {
    const { store } = await loadModules();
    const dress = await store.getProductBySlug("silk-slip-dress");
    const tee = await store.getProductBySlug("essential-cotton-tee");
    const scarce = dress!.variants![0];
    const plenty = tee!.variants![0];
    const plentyBefore = plenty.stock_quantity;

    const response = await post(body([
      { variant_id: scarce.id, quantity: scarce.stock_quantity + 1 },
      { variant_id: plenty.id, quantity: 1 },
    ]));
    expect(response.status).toBe(409);

    expect(await store.adminListOrders()).toHaveLength(0);
    expect(await stockOf(plenty.id)).toBe(plentyBefore);
    const movements = await store.getInventoryMovements(plenty.id);
    expect(movements.filter((m) => m.reason === "order_reserved")).toHaveLength(0);
    const reservations = await store.getInventoryReservations("none");
    expect(reservations).toEqual([]);
  });

  it("allows only one of two concurrent direct orders for the last unit", async () => {
    const { store } = await loadModules();
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    await store.replaceVariants(product!.id, [
      {
        sku: variant.sku,
        size: variant.size,
        color_name: variant.color_name,
        color_hex: variant.color_hex,
        stock_quantity: 1,
      },
    ]);
    const updated = await store.adminGetProduct(product!.id);
    const id = updated!.variants![0].id;

    const [a, b] = await Promise.all([
      post(body([{ variant_id: id, quantity: 1 }])),
      post(body([{ variant_id: id, quantity: 1 }])),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await store.adminListOrders()).toHaveLength(1);
    expect(await stockOf(id)).toBe(0);
  });

  it("reserves the exact variant chosen by the customer and restores all stock on cancellation", async () => {
    const { store } = await loadModules();
    const dress = await store.getProductBySlug("silk-slip-dress");
    const tee = await store.getProductBySlug("essential-cotton-tee");
    const chosen = dress!.variants!.find((v) => v.stock_quantity >= 2)!;
    const other = tee!.variants!.find((v) => v.stock_quantity >= 1)!;
    const chosenBefore = chosen.stock_quantity;
    const otherBefore = other.stock_quantity;

    const response = await post(body([
      { variant_id: chosen.id, quantity: 2 },
      { variant_id: other.id, quantity: 1 },
    ]));
    expect(response.status).toBe(200);
    const data = await response.json();
    const orders = await store.adminListOrders();
    expect(orders).toHaveLength(1);
    const saved = orders[0];
    expect(data.orderNumber).toBe(saved.order_number);

    // The size/colour belong to the requested variant_id; no substitution.
    expect(saved.items).toHaveLength(2);
    const line = saved.items!.find((i) => i.variant_id === chosen.id)!;
    expect(line).toMatchObject({
      sku_snapshot: chosen.sku,
      size_snapshot: chosen.size,
      color_snapshot: chosen.color_name,
      quantity: 2,
    });
    expect(saved.items!.some((i) => i.variant_id !== chosen.id && i.variant_id !== other.id)).toBe(
      false
    );
    expect(await stockOf(chosen.id)).toBe(chosenBefore - 2);
    expect(await stockOf(other.id)).toBe(otherBefore - 1);

    await store.adminSetOrderStatus(saved.id, "cancelled");
    expect(await stockOf(chosen.id)).toBe(chosenBefore);
    expect(await stockOf(other.id)).toBe(otherBefore);
    const reservations = await store.getInventoryReservations(saved.id);
    expect(reservations.filter((r) => r.status === "active")).toHaveLength(0);

    // A repeated cancellation must not add stock a second time.
    await store.adminSetOrderStatus(saved.id, "cancelled");
    expect(await stockOf(chosen.id)).toBe(chosenBefore);
    expect(await stockOf(other.id)).toBe(otherBefore);
  });
});
