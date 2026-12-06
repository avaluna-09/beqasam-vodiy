import { describe, expect, it } from "vitest";
import { buildOrderMessage, isTelegramConfigured, sendOrderNotification } from "@/lib/telegram/notify";
import type { Order } from "@/types";

const order: Order = {
  id: "ord-1",
  order_number: "CL-000042",
  customer_name: "Алина <script>alert(1)</script>",
  customer_phone: "+998 90 123 45 67",
  delivery_region: "tashkent-city",
  delivery_city: "Ташкент",
  delivery_address: "ул. Амира Темура, 10",
  delivery_type: "pickup",
  customer_comment: null,
  payment_preference: "on_confirmation",
  subtotal_uzs: 698000,
  delivery_fee_uzs: 0,
  total_uzs: 698000,
  order_status: "new",
  payment_status: "awaiting_confirmation",
  internal_notes: null,
  telegram_notified: false,
  telegram_error: null,
  locale: "ru",
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  items: [
    {
      id: "oi-1",
      order_id: "ord-1",
      product_id: "p-1",
      variant_id: "v-1",
      product_name_snapshot: "Шёлковое платье-комбинация",
      sku_snapshot: "P-W-DRESS-D5C-S",
      size_snapshot: "S",
      color_snapshot: "Шампань",
      image_snapshot: null,
      quantity: 2,
      unit_price_uzs: 349000,
      line_total_uzs: 698000,
    },
  ],
};

describe("telegram notifications", () => {
  it("builds a message with order number, items and totals", () => {
    const text = buildOrderMessage(order);
    expect(text).toContain("CL-000042");
    expect(text).toContain("Шёлковое платье-комбинация");
    expect(text).toContain("× 2");
    expect(text).toContain("+998 90 123 45 67");
    expect(text).toContain("Ташкент");
  });

  it("escapes HTML in customer-provided fields", () => {
    const text = buildOrderMessage(order);
    expect(text).not.toContain("<script>");
    expect(text).toContain("&lt;script&gt;");
  });

  it("skips sending when not configured (never throws)", async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    expect(isTelegramConfigured()).toBe(false);
    const result = await sendOrderNotification(order);
    expect(result.ok).toBe(false);
    expect(result.skipped).toBe(true);
  });
});