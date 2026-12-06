import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VariantInput } from "@/lib/db/repository";

const mocks = vi.hoisted(() => ({
  adminListProducts: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  replaceVariants: vi.fn(),
  assertPermission: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  getStore: () => ({
    adminListProducts: mocks.adminListProducts,
    createProduct: mocks.createProduct,
    updateProduct: mocks.updateProduct,
    replaceVariants: mocks.replaceVariants,
  }),
  isSupabaseConfigured: () => false,
}));

vi.mock("@/lib/admin/auth", () => ({
  assertPermission: mocks.assertPermission,
  checkDemoPassword: vi.fn(),
  clearAdminCookie: vi.fn(),
  getAdminRole: vi.fn(),
  setDemoAdminCookie: vi.fn(),
  supabaseSignIn: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { saveProductAction } from "@/lib/admin/actions";

const product = {
  name_ru: "Тестовое платье",
  name_uz: "Sinov ko‘ylagi",
  description_ru: "",
  description_uz: "",
  category_id: "category-1",
  gender: "women" as const,
  base_price_uzs: 100000,
  sale_price_uzs: null,
  is_active: true,
  is_featured: false,
};

const variant = (size: string, sku = "") => ({
  size,
  color_name: "Бежевый",
  color_hex: "#D5C2A3",
  sku,
  stock_quantity: 5,
});

describe("saveProductAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.assertPermission.mockResolvedValue(undefined);
    mocks.adminListProducts.mockResolvedValue([]);
    mocks.createProduct.mockImplementation(async (input: unknown) => ({
      id: "new-product",
      ...(input as Record<string, unknown>),
    }));
    mocks.replaceVariants.mockResolvedValue([]);
  });

  it("accepts empty SKUs and generates one per size", async () => {
    const result = await saveProductAction({
      ...product,
      variants: [variant("S"), variant("M"), variant("L")],
    });

    expect(result).toEqual({ ok: true, id: "new-product" });
    expect(mocks.assertPermission).toHaveBeenCalledWith("products");
    expect(mocks.replaceVariants).toHaveBeenCalledTimes(1);

    const written = mocks.replaceVariants.mock.calls[0][1] as VariantInput[];
    expect(written).toHaveLength(3);
    expect(new Set(written.map((v) => v.sku)).size).toBe(3);
    for (const v of written) expect(v.sku.length).toBeLessThanOrEqual(60);
  });

  it("keeps manual SKUs and rejects duplicates before writing", async () => {
    const ok = await saveProductAction({
      ...product,
      variants: [variant("S", "MANUAL-S"), variant("M", "MANUAL-M")],
    });
    expect(ok.ok).toBe(true);
    const written = mocks.replaceVariants.mock.calls[0][1] as VariantInput[];
    expect(written.map((v) => v.sku)).toEqual(["MANUAL-S", "MANUAL-M"]);

    vi.clearAllMocks();
    mocks.adminListProducts.mockResolvedValue([]);
    mocks.createProduct.mockImplementation(async (input: unknown) => ({
      id: "new-product-2",
      ...(input as Record<string, unknown>),
    }));
    const duplicate = await saveProductAction({
      ...product,
      variants: [variant("S", "SAME"), variant("M", "SAME")],
    });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.error).toBe("Артикул (SKU) должен быть уникальным");
    expect(mocks.replaceVariants).not.toHaveBeenCalled();
  });

  it("still rejects invalid colours and overlong SKUs", async () => {
    const badColour = await saveProductAction({
      ...product,
      variants: [{ ...variant("S"), color_hex: "D5C2A3" }],
    });
    expect(badColour).toEqual({
      ok: false,
      error: "Проверьте варианты (размер / цвет / артикул)",
    });

    const longSku = await saveProductAction({
      ...product,
      variants: [variant("S", "X".repeat(61))],
    });
    expect(longSku.ok).toBe(false);
    expect(mocks.replaceVariants).not.toHaveBeenCalled();
  });

  it("does not reuse a SKU already stored for another product", async () => {
    mocks.adminListProducts.mockResolvedValue([
      {
        id: "other-product",
        slug: "other-product",
        variants: [{ sku: "TAKEN-SKU" }],
      },
    ]);

    const result = await saveProductAction({
      ...product,
      variants: [variant("S", "TAKEN-SKU")],
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Артикул (SKU) должен быть уникальным");
    expect(mocks.replaceVariants).not.toHaveBeenCalled();
  });
});
