import { describe, expect, it } from "vitest";
import { formatPhone, formatPrice, generateOrderNumber, isValidUzPhone, slugify } from "@/lib/utils";
import { effectivePrice, totalStock } from "@/types";

describe("utils", () => {
  it("formats UZS prices with thin spaces and so'm suffix", () => {
    expect(formatPrice(349000)).toBe("349\u00A0000 so\u2018m");
    expect(formatPrice(1290000, "uz")).toContain("so\u2018m");
    expect(formatPrice(0)).toContain("0");
  });

  it("normalizes Uzbek phones", () => {
    expect(formatPhone("998901234567")).toBe("+998 90 123 45 67");
    expect(formatPhone("+998 (90) 123-45-67")).toBe("+998 90 123 45 67");
    expect(isValidUzPhone("+998901234567")).toBe(true);
    expect(isValidUzPhone("+79001234567")).toBe(false);
  });

  it("slugifies Cyrillic names", () => {
    expect(slugify("Шёлковое платье-комбинация")).toBe("shyolkovoe-plate-kombinatsiya");
    expect(slugify("  Брюки Wide Leg  ")).toBe("bryuki-wide-leg");
  });

  it("generates padded order numbers", () => {
    expect(generateOrderNumber(1)).toBe("CL-000001");
    expect(generateOrderNumber(1234)).toBe("CL-001234");
  });

  it("computes effective price and stock", () => {
    expect(effectivePrice({ base_price_uzs: 100000, sale_price_uzs: 80000 })).toBe(80000);
    expect(effectivePrice({ base_price_uzs: 100000, sale_price_uzs: null })).toBe(100000);
    // invalid sale (>= base) is ignored
    expect(effectivePrice({ base_price_uzs: 100000, sale_price_uzs: 120000 })).toBe(100000);
    expect(totalStock({ variants: [{ stock_quantity: 3 }, { stock_quantity: 0 }] as never })).toBe(3);
  });
});