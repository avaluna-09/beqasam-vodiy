import { describe, expect, it } from "vitest";
import { buildVariantInputs, generateAutoSku, type ProductVariantDraft } from "@/lib/admin/product-variants";

function draft(patch: Partial<ProductVariantDraft> = {}): ProductVariantDraft {
  return {
    sku: "",
    size: "M",
    color_name: "Бежевый",
    color_hex: "#D5C2A3",
    stock_quantity: 5,
    ...patch,
  };
}

const context = {
  productId: "22222222-2222-4222-8222-222222222222",
  slug: "test-audit-product",
  name: "Тестовое платье",
  reservedSkus: new Set<string>(),
};

describe("product variant SKU handling", () => {
  it("generates distinct SKUs for several sizes of the same colour", () => {
    const result = buildVariantInputs(
      [draft({ size: "S" }), draft({ size: "M" }), draft({ size: "L" })],
      context
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const skus = result.variants.map((v) => v.sku);
    expect(new Set(skus).size).toBe(3);
    for (const sku of skus) {
      expect(sku.length).toBeGreaterThan(0);
      expect(sku.length).toBeLessThanOrEqual(60);
      expect(sku).toMatch(/^[A-Z0-9-]+$/);
    }
    expect(skus[0]).toContain("S-");
    expect(skus[1]).toContain("M-");
    expect(skus[2]).toContain("L-");
  });

  it("keeps manual SKUs unchanged", () => {
    const result = buildVariantInputs([draft({ sku: "MANUAL-SKU-1" })], context);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.variants[0].sku).toBe("MANUAL-SKU-1");
  });

  it("rejects duplicate manual SKUs inside the payload", () => {
    const result = buildVariantInputs(
      [draft({ size: "S", sku: "DUP" }), draft({ size: "M", sku: "DUP" })],
      context
    );
    expect(result).toEqual({ ok: false, error: "Артикул (SKU) должен быть уникальным" });
  });

  it("rejects a manual SKU already used by another product", () => {
    const result = buildVariantInputs(
      [draft({ sku: "TAKEN" })],
      { ...context, reservedSkus: new Set(["TAKEN"]) }
    );
    expect(result.ok).toBe(false);
  });

  it("does not reuse another product's SKU for an auto-generated variant", () => {
    const first = generateAutoSku(draft(), context);
    const result = buildVariantInputs([draft()], {
      ...context,
      reservedSkus: new Set([first]),
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.variants[0].sku).not.toBe(first);
  });

  it("separates products with the same name and similar colours", () => {
    const first = generateAutoSku(draft({ color_hex: "#D5C2A3" }), context);
    const second = generateAutoSku(
      draft({ color_hex: "#D5C2A4" }),
      { ...context, productId: "33333333-3333-4333-8333-333333333333", slug: "test-audit-product-2" }
    );
    expect(first).not.toBe(second);
  });
});
