import { describe, expect, it } from "vitest";
import { toCustomerListProduct } from "@/lib/customer/types";
import type { Product } from "@/types";

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p-1",
    slug: "p-1",
    name_ru: "Товар",
    name_uz: "Mahsulot",
    description_ru: "",
    description_uz: "",
    category_id: "cat-1",
    gender: "women",
    base_price_uzs: 500_000,
    sale_price_uzs: null,
    is_active: true,
    is_featured: false,
    is_demo: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    images: [
      {
        id: "img-1",
        product_id: "p-1",
        url: "/p/one.jpg",
        alt_ru: "",
        alt_uz: "",
        sort_order: 0,
      },
      {
        id: "img-2",
        product_id: "p-1",
        url: "/p/two.jpg",
        alt_ru: "",
        alt_uz: "",
        sort_order: 1,
      },
    ],
    variants: [
      {
        id: "v-1",
        product_id: "p-1",
        sku: "SKU-1",
        size: "M",
        color_name: "Black",
        color_hex: "#111111",
        stock_quantity: 3,
      },
    ],
    ...overrides,
  };
}

describe("customer list product DTO", () => {
  it("uses the current catalog price, including a new sale price", () => {
    expect(toCustomerListProduct(product())?.price).toBe(500_000);
    expect(toCustomerListProduct(product({ sale_price_uzs: 420_000 }))?.price).toBe(420_000);
    expect(toCustomerListProduct(product({ base_price_uzs: 480_000 }))?.price).toBe(480_000);
  });

  it("drops inactive products and invalid prices instead of showing stale data", () => {
    expect(toCustomerListProduct(product({ is_active: false }))).toBeNull();
    expect(toCustomerListProduct(product({ base_price_uzs: 0 }))).toBeNull();
    expect(toCustomerListProduct(product({ sale_price_uzs: -1 }))?.price).toBe(500_000);
  });

  it("reports zero-stock products as unavailable but keeps their current price", () => {
    const soldOut = toCustomerListProduct(
      product({ variants: [{ ...product().variants![0], stock_quantity: 0 }] })
    );
    expect(soldOut).toMatchObject({ price: 500_000, available: false });
    expect(toCustomerListProduct(product())?.available).toBe(true);
  });

  it("uses the first catalog image and never a client-supplied field", () => {
    expect(toCustomerListProduct(product())?.image).toBe("/p/one.jpg");
    expect(toCustomerListProduct(product({ images: [] }))?.image).toBeNull();
  });
});
