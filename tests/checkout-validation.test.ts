import { describe, expect, it } from "vitest";
import { checkoutSchema } from "@/lib/validation/checkout";

const valid = {
  customer_name: "Алина Каримова",
  customer_phone: "998901234567",
  delivery_region: "tashkent-city",
  delivery_city: "Ташкент",
  delivery_address: "ул. Амира Темура, 10, кв. 5",
  delivery_type: "pickup",
  customer_comment: null,
  payment_preference: "on_confirmation",
  privacy_agreed: true as const,
  locale: "ru" as const,
  idempotency_key: "test-key-123456",
  website: "",
  items: [{ variant_id: "p-w-dress-v1", quantity: 1 }],
};

describe("checkoutSchema", () => {
  it("accepts a valid payload and normalizes phone digits", () => {
    const result = checkoutSchema.safeParse({ ...valid, customer_phone: "+998 (90) 123-45-67" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.customer_phone).toBe("998901234567");
  });

  it("rejects non-Uzbek phone numbers", () => {
    for (const phone of ["+7 900 123 45 67", "99890123456", "9989012345678", "12345"]) {
      expect(checkoutSchema.safeParse({ ...valid, customer_phone: phone }).success).toBe(false);
    }
  });

  it("rejects empty carts and oversized quantities", () => {
    expect(checkoutSchema.safeParse({ ...valid, items: [] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, items: [{ variant_id: "v", quantity: 0 }] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, items: [{ variant_id: "v", quantity: 21 }] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, items: [{ variant_id: "v", quantity: 1.5 }] }).success).toBe(false);
  });

  it("requires privacy consent", () => {
    expect(checkoutSchema.safeParse({ ...valid, privacy_agreed: false }).success).toBe(false);
  });

  it("rejects a filled honeypot", () => {
    expect(checkoutSchema.safeParse({ ...valid, website: "http://spam.example" }).success).toBe(false);
  });

  it("rejects unknown regions and locales", () => {
    expect(checkoutSchema.safeParse({ ...valid, delivery_region: "atlantis" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, locale: "en" }).success).toBe(false);
  });

  it("rejects short names and addresses", () => {
    expect(checkoutSchema.safeParse({ ...valid, customer_name: "А" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...valid, delivery_address: "1" }).success).toBe(false);
  });
});