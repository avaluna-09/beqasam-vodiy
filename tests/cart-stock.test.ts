import { describe, expect, it } from "vitest";
import {
  MAX_CART_QUANTITY,
  applyCartSnapshots,
  cartItemWithinStock,
  cartQuantityLimit,
  cartWithinStock,
  clampCartQuantity,
  mergeKnownStock,
  normalizedStock,
  quickVariantChoice,
  remainingStock,
  variantChoices,
  type CartSnapshot,
} from "@/lib/cart/stock";
import { cartItemFromVariant, lookProductAvailable, lookVariantOptions } from "@/lib/looks/cart";
import type { CartItem, Product, ProductVariant } from "@/types";

function item(overrides: Partial<CartItem> = {}): CartItem {
  return {
    productId: "p-1",
    variantId: "v-1",
    sku: "SKU-M",
    slug: "dress",
    name: "Чёрное платье",
    image: "/images/dress.webp",
    size: "M",
    color: "Чёрный",
    colorHex: "#000000",
    unitPrice: 450_000,
    quantity: 1,
    stock: 5,
    ...overrides,
  };
}

function snapshot(overrides: Partial<CartSnapshot> = {}): CartSnapshot {
  return {
    variantId: "v-1",
    available: true,
    stock: 5,
    unitPrice: 450_000,
    name_ru: "Чёрное платье",
    name_uz: "Qora ko‘ylak",
    image: "/images/dress-new.webp",
    ...overrides,
  };
}

function variant(id: string, stock_quantity: number, size = id === "v-2" ? "S" : "M"): ProductVariant {
  return {
    id,
    product_id: "p-1",
    sku: `SKU-${id}`,
    size,
    color_name: "Чёрный",
    color_hex: "#000000",
    stock_quantity,
  };
}

function product(variants: ProductVariant[]): Product {
  return {
    id: "p-1",
    slug: "dress",
    name_ru: "Чёрное платье",
    name_uz: "Qora ko‘ylak",
    description_ru: "",
    description_uz: "",
    category_id: "cat-1",
    gender: "women",
    base_price_uzs: 450_000,
    sale_price_uzs: null,
    is_active: true,
    is_featured: false,
    is_demo: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    variants,
  };
}

describe("cart stock limits", () => {
  it("normalises stock and never exceeds the checkout cap", () => {
    expect(normalizedStock(5)).toBe(5);
    expect(normalizedStock(5.9)).toBe(5);
    expect(normalizedStock(-2)).toBe(0);
    expect(normalizedStock(MAX_CART_QUANTITY + 100)).toBe(MAX_CART_QUANTITY);
    expect(normalizedStock(undefined)).toBe(0);
    expect(normalizedStock(Number.NaN)).toBe(0);
  });

  it("does not increase a legacy item whose stock is unknown", () => {
    expect(cartQuantityLimit(undefined, 3)).toBe(3);
    expect(cartQuantityLimit(undefined, 0)).toBe(0);
    expect(cartQuantityLimit(5)).toBe(5);
    expect(clampCartQuantity(4, undefined, 3)).toBe(3);
  });

  it("clamps repeated adds to the stock of the exact variant", () => {
    expect(clampCartQuantity(5 + 1, 5, 5)).toBe(5);
    expect(clampCartQuantity(5 + 1, 7, 5)).toBe(6);
    expect(clampCartQuantity(2, 0, 0)).toBe(0);
    expect(clampCartQuantity(3, 2, 0)).toBe(2);
    expect(mergeKnownStock(5, 3)).toBe(3);
    expect(mergeKnownStock(undefined, 5)).toBe(5);
    expect(mergeKnownStock(5, undefined)).toBe(5);
    expect(mergeKnownStock(undefined, undefined)).toBeUndefined();
  });

  it("computes remaining units after the same variant is already in the cart", () => {
    expect(remainingStock(5, 5)).toBe(0);
    expect(remainingStock(5, 2)).toBe(3);
    expect(remainingStock(5, 99)).toBe(0);
    expect(remainingStock(20, 0)).toBe(MAX_CART_QUANTITY);
    expect(remainingStock(25, 0)).toBe(MAX_CART_QUANTITY);
  });

  it("only allows checkout when every line has confirmed sufficient stock", () => {
    expect(cartItemWithinStock(item({ quantity: 5 }))).toBe(true);
    expect(cartItemWithinStock(item({ quantity: 6 }))).toBe(false);
    expect(cartItemWithinStock(item({ stock: 0 }))).toBe(false);
    expect(cartItemWithinStock(item({ stock: undefined }))).toBe(false);
    expect(cartWithinStock([item({ quantity: 5 })])).toBe(true);
    expect(cartWithinStock([item({ quantity: 5 }), item({ variantId: "v-2", quantity: 6 })])).toBe(
      false
    );
    expect(cartWithinStock([])).toBe(false);
  });

  it("applies server snapshots: clamps, removes sold-out lines and refreshes prices", () => {
    const synced = applyCartSnapshots(
      [
        item({ quantity: 6, unitPrice: 1 }),
        item({ variantId: "v-sold-out", quantity: 2 }),
        item({ variantId: "v-gone", quantity: 1 }),
      ],
      [snapshot({ unitPrice: 450_000 }), snapshot({ variantId: "v-sold-out", stock: 0 })],
      "ru"
    );

    expect(synced.limited).toBe(1);
    expect(synced.removed).toBe(1);
    expect(synced.items).toHaveLength(2);
    expect(synced.items[0]).toMatchObject({
      quantity: 5,
      stock: 5,
      unitPrice: 450_000,
      image: "/images/dress-new.webp",
    });
    expect(synced.items[1]).toMatchObject({ variantId: "v-gone", stock: 0 });
    expect(cartWithinStock(synced.items)).toBe(false);
  });

  it("keeps other cart lines intact when one variant has insufficient stock", () => {
    const synced = applyCartSnapshots(
      [
        item({ quantity: 6, unitPrice: 100 }),
        item({ variantId: "v-2", sku: "SKU-v-2", size: "S", quantity: 2, unitPrice: 200 }),
        item({ variantId: "v-3", sku: "SKU-v-3", quantity: 1, unitPrice: 300 }),
      ],
      [snapshot({ stock: 4 }), snapshot({ variantId: "v-2", stock: 2, unitPrice: 200 })],
      "ru"
    );

    // Only the insufficient line is reported and clamped; the rest survive.
    expect(synced.limited).toBe(1);
    expect(synced.removed).toBe(0);
    expect(synced.items).toHaveLength(3);
    expect(synced.items[0]).toMatchObject({ variantId: "v-1", quantity: 4, stock: 4 });
    expect(synced.items[1]).toMatchObject({ variantId: "v-2", quantity: 2, unitPrice: 200 });
    expect(synced.items[2]).toMatchObject({
      variantId: "v-3",
      quantity: 1,
      unitPrice: 300,
      stock: 0,
    });
  });

  it("uses the localized product name from the server snapshot", () => {
    const synced = applyCartSnapshots([item()], [snapshot()], "uz");
    expect(synced.items[0]?.name).toBe("Qora ko‘ylak");
  });

  it("never silently replaces an exhausted colour with another variant", () => {
    const dress = product([variant("v-1", 1, "M"), variant("v-2", 2, "M")]);
    const cart = new Map([["v-1", 1]]);
    const choices = variantChoices(dress.variants ?? [], "M", cart);

    expect(choices.map((choice) => [choice.variant.id, choice.remaining])).toEqual([
      ["v-1", 0],
      ["v-2", 2],
    ]);
    // The UI disables v-1 and requires an explicit click on v-2; no automatic
    // fallback to the only remaining colour is allowed.
    expect(choices.filter((choice) => choice.remaining > 0).map((c) => c.variant.id)).toEqual([
      "v-2",
    ]);
    expect(variantChoices(dress.variants ?? [], "M").map((c) => c.variant.id)).toEqual([
      "v-1",
      "v-2",
    ]);
  });

  it("requires an explicit colour choice even when only one colour remains", () => {
    const dress = product([variant("v-1", 1, "M"), variant("v-2", 2, "M")]);
    const cart = new Map([["v-1", 1]]);
    const choice = quickVariantChoice(dress.variants ?? [], "M", cart);

    expect(choice.kind).toBe("choose");
    if (choice.kind === "choose") {
      expect(choice.options.map((option) => [option.variant.id, option.remaining])).toEqual([
        ["v-1", 0],
        ["v-2", 2],
      ]);
    }
    // A size with exactly one real variant may still be added in one click.
    expect(quickVariantChoice([variant("v-1", 2, "M")], "M")).toMatchObject({
      kind: "add",
      variant: { id: "v-1" },
    });
    expect(quickVariantChoice([variant("v-1", 0, "M")], "M")).toEqual({ kind: "unavailable" });
  });

  it("disables look variants already maxed out in the cart", () => {
    const dress = product([variant("v-1", 5), variant("v-2", 4)]);
    const options = lookVariantOptions(dress, new Map([["v-1", 5]]));
    expect(options.find((option) => option.key === "v-1")).toMatchObject({
      stock: 5,
      remaining: 0,
      available: false,
    });
    expect(options.find((option) => option.key === "v-2")).toMatchObject({
      remaining: 4,
      available: true,
    });
    expect(lookProductAvailable(dress, new Map([["v-1", 5], ["v-2", 4]]))).toBe(false);
    expect(cartItemFromVariant(dress, variant("v-1", 5), "ru").stock).toBe(5);
  });
});
