import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DemoRepository } from "@/lib/db/demo-store";
import type { CreateOrderInput, SizeGuideInput } from "@/lib/db/repository";

/**
 * DemoRepository semantics tests. These mirror the guarantees of the
 * Supabase place_order RPC: server-side prices, atomic stock, idempotency.
 */

let tmpDir: string;
let store: DemoRepository;

function orderInput(overrides: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    customer_name: "Тест Клиент",
    customer_phone: "+998 90 123 45 67",
    delivery_region: "tashkent-city",
    delivery_city: "Ташкент",
    delivery_address: "ул. Тестовая, 1",
    delivery_type: "pickup",
    customer_comment: null,
    payment_preference: "on_confirmation",
    locale: "ru",
    idempotency_key: `key-${Math.random().toString(36).slice(2)}`,
    items: [{ variant_id: "p-w-dress-v1", quantity: 1 }],
    ...overrides,
  };
}

beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "clothes-test-"));
  process.env.DEMO_DATA_DIR = tmpDir;
  vi.resetModules();
  const mod = await import("@/lib/db/demo-store");
  store = new mod.DemoRepository();
});

afterEach(() => {
  delete process.env.DEMO_DATA_DIR;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("DemoRepository checkout", () => {
  it("uses database prices, never client input", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    expect(product).not.toBeNull();
    const variant = product!.variants![0];
    const result = await store.createOrder(orderInput({ items: [{ variant_id: variant.id, quantity: 2 }] }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      const expectedUnit =
        product!.sale_price_uzs != null && product!.sale_price_uzs < product!.base_price_uzs
          ? product!.sale_price_uzs
          : product!.base_price_uzs;
      expect(result.order.items![0].unit_price_uzs).toBe(expectedUnit);
      expect(result.order.subtotal_uzs).toBe(expectedUnit * 2);
      expect(result.order.order_number).toBe("CL-000001");
      expect(result.order.order_status).toBe("new");
      expect(result.order.payment_status).toBe("awaiting_confirmation");
    }
  });

  it("applies sale price when present", async () => {
    const coat = await store.getProductBySlug("oversize-wool-coat");
    expect(coat!.sale_price_uzs).toBe(1090000);
    const variant = coat!.variants!.find((v) => v.stock_quantity > 0)!;
    const result = await store.createOrder(orderInput({ items: [{ variant_id: variant.id, quantity: 1 }] }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.order.items![0].unit_price_uzs).toBe(1090000);
  });

  it("decrements stock after purchase", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants!.find((v) => v.stock_quantity >= 2)!;
    const before = variant.stock_quantity;
    const result = await store.createOrder(orderInput({ items: [{ variant_id: variant.id, quantity: 2 }] }));
    expect(result.ok).toBe(true);
    const snapshots = await store.getVariantSnapshots([variant.id]);
    expect(snapshots[0].stock).toBe(before - 2);
  });

  it("rejects orders exceeding stock (no overselling)", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    const result = await store.createOrder(
      orderInput({ items: [{ variant_id: variant.id, quantity: variant.stock_quantity + 1 }] })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("unavailable");
    // stock untouched
    const snapshots = await store.getVariantSnapshots([variant.id]);
    expect(snapshots[0].stock).toBe(variant.stock_quantity);
  });

  it("allows exactly one of two concurrent orders for the last item", async () => {
    // Set a variant's stock to exactly 1
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    await store.replaceVariants(product!.id, [
      { sku: variant.sku, size: variant.size, color_name: variant.color_name, color_hex: variant.color_hex, stock_quantity: 1 },
    ]);
    const updated = await store.adminGetProduct(product!.id);
    const lastVariant = updated!.variants![0];

    const [a, b] = await Promise.all([
      store.createOrder(orderInput({ items: [{ variant_id: lastVariant.id, quantity: 1 }] })),
      store.createOrder(orderInput({ items: [{ variant_id: lastVariant.id, quantity: 1 }] })),
    ]);
    const successes = [a, b].filter((r) => r.ok);
    expect(successes).toHaveLength(1);
    const failure = [a, b].find((r) => !r.ok);
    expect(failure && !failure.ok && failure.error).toBe("unavailable");
    const snapshots = await store.getVariantSnapshots([lastVariant.id]);
    expect(snapshots[0].stock).toBe(0);
  });

  it("returns the same order for a repeated idempotency key", async () => {
    const input = orderInput();
    const first = await store.createOrder(input);
    const second = await store.createOrder(input);
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.order.id).toBe(first.order.id);
      expect(second.order.order_number).toBe(first.order.order_number);
    }
    const orders = await store.adminListOrders();
    expect(orders).toHaveLength(1);
  });

  it("serializes concurrent retries with the same idempotency key", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    const before = variant.stock_quantity;
    const input = orderInput({
      idempotency_key: "concurrent-retry-key-123",
      items: [{ variant_id: variant.id, quantity: 1 }],
    });

    const [first, retry] = await Promise.all([
      store.createOrder(input),
      store.createOrder(input),
    ]);

    expect(first.ok && retry.ok).toBe(true);
    if (first.ok && retry.ok) {
      expect(retry.order.id).toBe(first.order.id);
      expect(retry.order.order_number).toBe(first.order.order_number);
    }
    expect(await store.adminListOrders()).toHaveLength(1);
    const snapshots = await store.getVariantSnapshots([variant.id]);
    expect(snapshots[0].stock).toBe(before - 1);
  });

  it("does not disclose a prior order when another phone reuses its key", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    const before = variant.stock_quantity;
    const idempotencyKey = "shared-order-key-123";
    const first = await store.createOrder(orderInput({
      idempotency_key: idempotencyKey,
      items: [{ variant_id: variant.id, quantity: 1 }],
    }));
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const replay = await store.createOrder(orderInput({
      idempotency_key: idempotencyKey,
      customer_phone: "+998 90 555 55 55",
    }));
    expect(replay).toEqual({ ok: false, error: "validation", message: "idempotency_conflict" });
    expect(await store.adminListOrders()).toHaveLength(1);
    const snapshots = await store.getVariantSnapshots([variant.id]);
    expect(snapshots[0].stock).toBe(before - 1);
  });

  it("rejects empty carts and unknown variants", async () => {
    const empty = await store.createOrder(orderInput({ items: [] }));
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error).toBe("empty_cart");

    const unknown = await store.createOrder(orderInput({ items: [{ variant_id: "does-not-exist", quantity: 1 }] }));
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error).toBe("unavailable");
  });

  it("rejects unknown delivery methods", async () => {
    const result = await store.createOrder(orderInput({ delivery_type: "teleport" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("validation");
  });

  it("restores stock on cancellation exactly once", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants!.find((v) => v.stock_quantity >= 3)!;
    const before = variant.stock_quantity;
    const result = await store.createOrder(orderInput({ items: [{ variant_id: variant.id, quantity: 3 }] }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    await store.adminSetOrderStatus(result.order.id, "cancelled");
    let snapshots = await store.getVariantSnapshots([variant.id]);
    expect(snapshots[0].stock).toBe(before);

    // cancelling again must NOT add stock a second time
    await store.adminSetOrderStatus(result.order.id, "cancelled");
    snapshots = await store.getVariantSnapshots([variant.id]);
    expect(snapshots[0].stock).toBe(before);
  });

  it("assigns sequential order numbers", async () => {
    const a = await store.createOrder(orderInput());
    const b = await store.createOrder(orderInput());
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.order.order_number).toBe("CL-000001");
      expect(b.order.order_number).toBe("CL-000002");
    }
  });

  it("hides inactive products from the storefront", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    await store.setProductActive(product!.id, false);
    expect(await store.getProductBySlug("silk-slip-dress")).toBeNull();
    const result = await store.createOrder(orderInput({ items: [{ variant_id: product!.variants![0].id, quantity: 1 }] }));
    expect(result.ok).toBe(false);
  });

  it("sees demo data written by another server module instance", async () => {
    // Next.js can load demo-store separately for pages and server actions.
    // A mutation in one instance must not leave a stale cache in another.
    await store.getSettings();
    const file = path.join(tmpDir, "demo-db.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as { settings: { tagline: string } };
    data.settings.tagline = "EXTERNAL UPDATE";
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
    expect((await store.getSettings()).tagline).toBe("EXTERNAL UPDATE");
  });
});

describe("Phase 2 — inventory journal, reservations and tracking", () => {
  it("records journal, reservation, status history and pending payment", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants![0];
    const result = await store.createOrder(orderInput({ items: [{ variant_id: variant.id, quantity: 1 }] }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const movements = await store.getInventoryMovements(variant.id);
    const reservations = await store.getInventoryReservations(result.order.id);
    const history = await store.getOrderStatusHistory(result.order.id);
    const payments = await store.getPayments(result.order.id);

    expect(movements.some((m) => m.reason === "order_reserved" && m.delta === -1)).toBe(true);
    expect(reservations).toHaveLength(1);
    expect(reservations[0].status).toBe("active");
    expect(reservations[0].expires_at).toBeTruthy();
    expect(history.map((e) => e.to_status)).toEqual(["new"]);
    expect(payments).toHaveLength(1);
    expect(payments[0].status).toBe("pending");
  });

  it("exposes order details only by unguessable access token", async () => {
    const result = await store.createOrder(orderInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.access_token).toMatch(/^[0-9a-f-]{36}$/i);
    const trackedOrder = await store.getOrderByAccessToken(result.order.access_token!);
    expect(trackedOrder?.id).toBe(result.order.id);
    expect(trackedOrder).not.toHaveProperty("access_token");
    expect(await store.getOrderByAccessToken("wrong-token")).toBeNull();
  });

  it("reactivates a cancelled order only when every SKU is available", async () => {
    const product = await store.getProductBySlug("silk-slip-dress");
    const variant = product!.variants!.find((v) => v.stock_quantity >= 2)!;
    const before = variant.stock_quantity;
    const result = await store.createOrder(orderInput({ items: [{ variant_id: variant.id, quantity: 2 }] }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    await store.adminSetOrderStatus(result.order.id, "cancelled");
    expect((await store.getVariantSnapshots([variant.id]))[0].stock).toBe(before);

    await store.adminSetOrderStatus(result.order.id, "confirmed");
    expect((await store.getVariantSnapshots([variant.id]))[0].stock).toBe(before - 2);
    const reservations = await store.getInventoryReservations(result.order.id);
    expect(reservations.filter((r) => r.status === "active")).toHaveLength(1);

    await store.adminSetOrderStatus(result.order.id, "cancelled");
    const updated = await store.adminGetProduct(product!.id);
    await store.replaceVariants(product!.id, updated!.variants!.map((v) => ({ ...v, stock_quantity: 0 })));
    await expect(store.adminSetOrderStatus(result.order.id, "confirmed")).rejects.toThrow("INSUFFICIENT_STOCK");
  });

  it("releases expired reservations and cancels the open order", async () => {
    const result = await store.createOrder(orderInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const file = path.join(tmpDir, "demo-db.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as {
      inventoryReservations: { expires_at: string }[];
    };
    data.inventoryReservations.forEach((r) => {
      r.expires_at = new Date(Date.now() - 1000).toISOString();
    });
    fs.writeFileSync(file, JSON.stringify(data));

    vi.resetModules();
    const reloaded = await import("@/lib/db/demo-store");
    const store2 = new reloaded.DemoRepository();
    const released = await store2.releaseExpiredReservations();
    expect(released).toBeGreaterThan(0);
    const cancelled = await store2.adminGetOrder(result.order.id);
    expect(cancelled?.order_status).toBe("cancelled");
    const history = await store2.getOrderStatusHistory(result.order.id);
    expect(history.at(-1)?.to_status).toBe("cancelled");
    expect(history.at(-1)?.note).toBe("reservation_expired");
  });

  it("blocks status transitions once a reservation has expired", async () => {
    const result = await store.createOrder(orderInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const file = path.join(tmpDir, "demo-db.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as {
      inventoryReservations: { expires_at: string }[];
    };
    data.inventoryReservations.forEach((r) => {
      r.expires_at = new Date(Date.now() - 1000).toISOString();
    });
    fs.writeFileSync(file, JSON.stringify(data));

    vi.resetModules();
    const reloaded = await import("@/lib/db/demo-store");
    const store2 = new reloaded.DemoRepository();
    await expect(store2.adminSetOrderStatus(result.order.id, "confirmed")).rejects.toThrow(
      "RESERVATION_EXPIRED"
    );
    expect((await store2.adminGetOrder(result.order.id))?.order_status).toBe("new");
  });

  it("keeps stock deducted when a shipped order's reservation expires", async () => {
    const result = await store.createOrder(orderInput());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    await store.adminSetOrderStatus(result.order.id, "shipped");
    const variant = orderInput().items[0].variant_id;
    const afterShipment = (await store.getVariantSnapshots([variant]))[0].stock;

    const file = path.join(tmpDir, "demo-db.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8")) as {
      inventoryReservations: { expires_at: string }[];
    };
    data.inventoryReservations.forEach((r) => {
      r.expires_at = new Date(Date.now() - 1000).toISOString();
    });
    fs.writeFileSync(file, JSON.stringify(data));

    vi.resetModules();
    const reloaded = await import("@/lib/db/demo-store");
    const store2 = new reloaded.DemoRepository();
    expect(await store2.releaseExpiredReservations()).toBe(0);
    expect((await store2.getVariantSnapshots([variant]))[0].stock).toBe(afterShipment);
    expect((await store2.adminGetOrder(result.order.id))?.order_status).toBe("shipped");
    const reservations = await store2.getInventoryReservations(result.order.id);
    expect(reservations[0].status).toBe("fulfilled");
  });
});

describe("DemoRepository size guide editing", () => {
  function guideInput(overrides: Partial<SizeGuideInput> = {}): SizeGuideInput {
    return {
      product_id: "p-w-dress",
      category_id: null,
      name_ru: "Таблица размеров",
      name_uz: "Oʻlcham jadvali",
      garment_type: "Платье",
      fit_preference: "regular",
      stretch_percent: 0,
      fit_notes_ru: "",
      fit_notes_uz: "",
      is_active: true,
      measurements: [
        {
          size_label: "S",
          garment_chest_cm: 88,
          garment_waist_cm: 72,
          garment_hips_cm: 96,
          garment_length_cm: 115,
          height_min_cm: 155,
          height_max_cm: 165,
          sort_order: 0,
        },
      ],
      ...overrides,
    };
  }

  it("updates an existing guide in place without duplicating it", async () => {
    const created = await store.saveSizeGuide(guideInput());
    const updated = await store.saveSizeGuide(
      guideInput({
        id: created.id,
        name_ru: "Обновлённая таблица",
        stretch_percent: 5,
        measurements: [
          {
            size_label: "M",
            garment_chest_cm: 94,
            garment_waist_cm: 78,
            garment_hips_cm: 102,
            garment_length_cm: 117,
            height_min_cm: 160,
            height_max_cm: 170,
            sort_order: 0,
          },
        ],
      })
    );

    expect(updated.id).toBe(created.id);
    expect(updated.name_ru).toBe("Обновлённая таблица");
    expect(updated.stretch_percent).toBe(5);
    expect(updated.product_id).toBe("p-w-dress");
    expect(updated.measurements?.map((m) => m.size_label)).toEqual(["M"]);
    const all = await store.adminListSizeGuides();
    expect(all.filter((g) => g.product_id === "p-w-dress").length).toBe(1);
  });

  it("rejects a second guide for the same owner instead of creating a duplicate", async () => {
    await store.saveSizeGuide(guideInput());
    await expect(store.saveSizeGuide(guideInput({ name_ru: "Дубликат" }))).rejects.toThrow(
      /already exists/
    );
    expect(
      (await store.adminListSizeGuides()).filter((g) => g.product_id === "p-w-dress").length
    ).toBe(1);
  });

  it("rejects an edit with an unknown id instead of creating a second guide", async () => {
    await expect(store.saveSizeGuide(guideInput({ id: "missing-guide" }))).rejects.toThrow();
    expect((await store.adminListSizeGuides()).every((g) => g.id !== "missing-guide")).toBe(true);
  });

  it("keeps the edited guide after the process reloads", async () => {
    const created = await store.saveSizeGuide(guideInput());
    await store.saveSizeGuide(
      guideInput({ id: created.id, name_ru: "После перезагрузки", stretch_percent: 10 })
    );
    vi.resetModules();
    const reloaded = await import("@/lib/db/demo-store");
    const store2 = new reloaded.DemoRepository();
    const guides = await store2.adminListSizeGuides();
    expect(guides.find((g) => g.id === created.id)?.name_ru).toBe("После перезагрузки");
    expect(guides.find((g) => g.id === created.id)?.stretch_percent).toBe(10);
  });
});

describe("DemoRepository customer lists", () => {
  it("keeps favourites unique when the same product is saved twice", async () => {
    await store.setFavorite("customer-a", "p-w-dress", true);
    await store.setFavorite("customer-a", "p-w-tee", true);
    await store.setFavorite("customer-a", "p-w-dress", true);
    // Re-saving an existing favourite does not duplicate it or change its
    // position at repository level; the API/cookie layer owns "newest first".
    expect((await store.getFavorites("customer-a")).map((p) => p.id)).toEqual([
      "p-w-tee",
      "p-w-dress",
    ]);
  });

  it("moves a re-viewed product to the front without duplicates", async () => {
    await store.trackProductView("customer-a", "p-w-dress");
    await store.trackProductView("customer-a", "p-w-tee");
    await store.trackProductView("customer-a", "p-w-dress");
    expect((await store.getRecentlyViewed("customer-a")).map((p) => p.id)).toEqual([
      "p-w-dress",
      "p-w-tee",
    ]);
  });

  it("clearing history leaves favourites and orders untouched", async () => {
    await store.setFavorite("customer-a", "p-w-dress", true);
    await store.trackProductView("customer-a", "p-w-dress");
    const order = await store.createOrder(orderInput());
    expect(order.ok).toBe(true);

    await store.clearRecentlyViewed("customer-a");

    expect(await store.getRecentlyViewed("customer-a")).toEqual([]);
    expect((await store.getFavorites("customer-a")).map((p) => p.id)).toEqual(["p-w-dress"]);
    expect(await store.adminListOrders()).toHaveLength(1);
  });

  it("hides inactive products from both lists", async () => {
    await store.setFavorite("customer-a", "p-w-dress", true);
    await store.trackProductView("customer-a", "p-w-dress");
    await store.setProductActive("p-w-dress", false);

    expect(await store.getFavorites("customer-a")).toEqual([]);
    expect(await store.getRecentlyViewed("customer-a")).toEqual([]);
  });

  it("isolates lists between customers", async () => {
    await store.setFavorite("customer-a", "p-w-dress", true);
    await store.trackProductView("customer-a", "p-w-dress");
    expect(await store.getFavorites("customer-b")).toEqual([]);
    expect(await store.getRecentlyViewed("customer-b")).toEqual([]);
  });
});
