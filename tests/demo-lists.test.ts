import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("@/lib/db", () => ({
  isSupabaseConfigured: () => false,
}));

import {
  attachDemoListsCookie,
  demoListProducts,
  demoListsEnabled,
  normalizeDemoLists,
  readDemoLists,
} from "@/lib/customer/demo-lists";
import type { StoreRepository } from "@/lib/db/repository";
import type { Product } from "@/types";

const COOKIE = "clothes_demo_lists";

function catalogProduct(id: string, overrides: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name_ru: id,
    name_uz: id,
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
    variants: [
      {
        id: `v-${id}`,
        product_id: id,
        sku: `SKU-${id}`,
        size: "M",
        color_name: "Black",
        color_hex: "#111111",
        stock_quantity: 2,
      },
    ],
    ...overrides,
  };
}

describe("demo customer lists cookie", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", "0123456789abcdef0123456789abcdef");
    vi.stubEnv("NODE_ENV", "production");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is enabled only in demo mode", () => {
    expect(demoListsEnabled()).toBe(true);
  });

  it("round-trips a signed list through a fresh request", () => {
    const lists = normalizeDemoLists({
      favorites: ["p-w-dress", "p-w-tee"],
      recent: ["p-w-suit"],
    });
    const request = new NextRequest("http://localhost/api/customer/lists");
    const response = attachDemoListsCookie(NextResponse.json({}), lists, request);
    const token = response.cookies.get(COOKIE)?.value;

    expect(token).toBeTruthy();
    const responseCookie = response.cookies.get(COOKIE);
    expect(responseCookie?.httpOnly).toBe(true);
    expect(responseCookie?.secure).toBe(true);
    expect(responseCookie?.sameSite).toBe("lax");

    const nextRequest = new NextRequest("http://localhost/api/customer/lists", {
      headers: { cookie: `${COOKIE}=${token}` },
    });
    expect(readDemoLists(nextRequest)).toEqual(lists);
  });

  it("rejects a tampered cookie", () => {
    const request = new NextRequest("http://localhost/api/customer/lists", {
      headers: { cookie: `${COOKIE}=header.payload.bad-signature` },
    });
    expect(readDemoLists(request)).toBeNull();
  });

  it("caps and sanitizes product ids", () => {
    const lists = normalizeDemoLists({
      favorites: ["p-w-dress", "../bad", "p-w-dress", ""],
      recent: ["p-w-suit"],
    });
    expect(lists).toEqual({ favorites: ["p-w-dress"], recent: ["p-w-suit"] });
  });

  it("resolves normalized IDs through the catalog, with current price and availability", async () => {
    const store = {
      adminGetProduct: async (id: string) => {
        if (id === "p-active") return catalogProduct(id, { base_price_uzs: 390_000 });
        if (id === "p-inactive") return catalogProduct(id, { is_active: false });
        return null;
      },
    } as unknown as StoreRepository;
    const lists = normalizeDemoLists({
      favorites: ["p-active", "p-active", "p-inactive", "missing"],
      recent: [],
    });

    const items = await demoListProducts(store, lists.favorites);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: "p-active", price: 390_000, available: true });
  });
});
