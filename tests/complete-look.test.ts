import { describe, expect, it } from "vitest";
import {
  cartItemFromVariant,
  lookBundleTotal,
  lookProductAvailable,
  lookVariantOptions,
} from "@/lib/looks/cart";
import { recommendCompleteLook, recommendSimilarProducts } from "@/lib/looks/recommend";
import type { Category, Outfit, Product, ProductVariant } from "@/types";

function category(id: string, slug: string, name_ru: string, is_active = true): Category {
  return {
    id,
    slug,
    gender: "women",
    name_ru,
    name_uz: slug,
    sort_order: 1,
    is_active,
  };
}

const CATEGORIES: Record<string, Category> = {
  "cat-dress": category("cat-dress", "dresses", "платья"),
  "cat-blazer": category("cat-blazer", "blazers", "Жакеты"),
  "cat-knit": category("cat-knit", "knitwear", "Трикотаж"),
  "cat-shoes": category("cat-shoes", "shoes", "Обувь"),
  "cat-bags": category("cat-bags", "bags", "Сумки"),
  "cat-accessories": category("cat-accessories", "accessories", "Аксессуары"),
  "cat-suits": category("cat-suits", "suits", "Костюмы"),
};

function variant(id: string, stock_quantity: number): ProductVariant {
  return {
    id: `v-${id}`,
    product_id: id,
    sku: `SKU-${id}`,
    size: "M",
    color_name: "Black",
    color_hex: "#111111",
    stock_quantity,
  };
}

function product(id: string, overrides: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name_ru: id,
    name_uz: id,
    description_ru: "",
    description_uz: "",
    category_id: "cat-dress",
    category: CATEGORIES[overrides.category_id ?? "cat-dress"],
    gender: "women",
    base_price_uzs: 100_000,
    sale_price_uzs: null,
    is_active: true,
    is_featured: false,
    is_demo: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    variants: [variant(id, 5)],
    ...overrides,
  };
}

function outfit(id: string, productIds: string[], overrides: Partial<Outfit> = {}): Outfit {
  return {
    id,
    slug: id,
    title_ru: id,
    title_uz: id,
    description_ru: "",
    description_uz: "",
    gender: "women",
    season: "all",
    style: "classic",
    is_active: true,
    is_demo: false,
    items: productIds.map((productId, index) => ({
      id: `${id}-${index}`,
      outfit_id: id,
      product_id: productId,
      sort_order: index,
      is_required: true,
    })),
    ...overrides,
  };
}

describe("automatic complete-the-look recommendations", () => {
  const current = product("current");

  it("uses only real, active, in-stock, same-gender complementary products and respects the limit", () => {
    const candidates = [
      product("current"),
      product("hidden", { category_id: "cat-blazer", is_active: false }),
      product("other-gender", { category_id: "cat-shoes", gender: "men" }),
      product("out-of-stock", {
        category_id: "cat-bags",
        variants: [variant("out-of-stock", 0)],
      }),
      product("no-price", { category_id: "cat-accessories", base_price_uzs: 0 }),
      product("alternative-dress", { base_price_uzs: 98_000 }),
      product("far", { category_id: "cat-blazer", base_price_uzs: 400_000 }),
      product("near", { category_id: "cat-blazer", base_price_uzs: 105_000 }),
      product("cheaper", { category_id: "cat-knit", base_price_uzs: 95_000 }),
    ];
    expect(recommendCompleteLook(current, candidates, 3).map((p) => p.id)).toEqual([
      "near",
      "cheaper",
      "far",
    ]);
  });

  it("never sells an alternative dress as a complement", () => {
    expect(recommendCompleteLook(current, [product("other-dress")])).toEqual([]);
    expect(
      recommendCompleteLook(current, [product("jacket", { category_id: "cat-blazer" })]).map(
        (p) => p.id
      )
    ).toEqual(["jacket"]);
  });

  it("recommends jackets, knitwear, shoes, bags and accessories for a dress", () => {
    const ids = recommendCompleteLook(
      current,
      [
        product("jacket", { category_id: "cat-blazer" }),
        product("cardigan", { category_id: "cat-knit" }),
        product("shoes", { category_id: "cat-shoes" }),
        product("bag", { category_id: "cat-bags" }),
        product("earrings", { category_id: "cat-accessories" }),
        product("other-dress"),
        product("suit", { category_id: "cat-suits" }),
      ],
      6
    ).map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining(["jacket", "cardigan", "shoes", "bag", "earrings"])
    );
    expect(ids).not.toContain("other-dress");
    expect(ids).not.toContain("suit");
  });

  it("uses stylist style/season metadata when it is available", () => {
    const zipped = product("zz-jacket", { category_id: "cat-blazer" });
    const alpha = product("aa-jacket", { category_id: "cat-blazer" });
    const curated = outfit("curated", ["current", "zz-jacket"]);
    expect(recommendCompleteLook(current, [zipped, alpha], 2, [curated]).map((p) => p.id)).toEqual([
      "zz-jacket",
      "aa-jacket",
    ]);
    expect(
      recommendCompleteLook(current, [zipped, alpha], 2, [{ ...curated, is_active: false }]).map(
        (p) => p.id
      )
    ).toEqual(["aa-jacket", "zz-jacket"]);
  });

  it("returns an empty look only when nothing compatible remains", () => {
    expect(recommendCompleteLook(current, [])).toEqual([]);
    expect(recommendCompleteLook(current, [product("only-dress")])).toEqual([]);
    expect(
      recommendCompleteLook(current, [product("blazer", { category_id: "cat-blazer" })], 0)
    ).toEqual([]);
  });

  it("deduplicates candidates by product id", () => {
    const result = recommendCompleteLook(current, [
      product("a", { category_id: "cat-blazer" }),
      product("a", { category_id: "cat-blazer" }),
      product("b", { category_id: "cat-shoes" }),
    ]);
    expect(result.map((p) => p.id)).toEqual(["a", "b"]);
  });
});

describe("similar products", () => {
  const current = product("current");

  it("keeps same-category alternatives out of the look but shows them as similar", () => {
    const candidates = [
      product("other-dress", { base_price_uzs: 110_000 }),
      product("jacket", { category_id: "cat-blazer" }),
      product("sold-out-dress", { variants: [variant("sold-out-dress", 0)] }),
      product("other-gender-dress", { gender: "men" }),
    ];
    const lookIds = recommendCompleteLook(current, candidates, 3).map((p) => p.id);
    expect(lookIds).toEqual(["jacket"]);
    expect(recommendSimilarProducts(current, candidates, 4, lookIds).map((p) => p.id)).toEqual([
      "other-dress",
    ]);
  });
});

describe("manual look variant selection and pricing", () => {
  const black = product("black", {
    name_ru: "Чёрное классическое платье — ТЕСТ",
    name_uz: "Qora klassik ko‘ylak — TEST",
    base_price_uzs: 450_000,
    variants: [
      { ...variant("black-s-black", 3), size: "S" },
      { ...variant("black-m-black", 2), size: "M" },
      { ...variant("black-l-black", 0), size: "L" },
    ],
    images: [
      {
        id: "img-1",
        product_id: "black",
        url: "/images/black.webp",
        alt_ru: "Чёрное платье",
        alt_uz: "Qora ko‘ylak",
        sort_order: 1,
      },
    ],
  });
  const beige = product("beige", {
    name_ru: "Элегантное бежевое платье — ТЕСТ",
    name_uz: "Nafis bej ko‘ylak — TEST",
    base_price_uzs: 350_000,
    variants: [
      { ...variant("beige-s-beige", 4), size: "S", color_name: "Бежевый", color_hex: "#D5C2A3" },
      { ...variant("beige-m-beige", 0), size: "M", color_name: "Бежевый", color_hex: "#D5C2A3" },
    ],
  });

  it("marks real sold-out variants unavailable and never invents options", () => {
    const options = lookVariantOptions(black);
    expect(options.map((o) => o.size)).toEqual(["S", "M", "L"]);
    expect(options.map((o) => o.available)).toEqual([true, true, false]);
    expect(options.find((o) => o.size === "L")?.stock).toBe(0);
    expect(lookProductAvailable(black)).toBe(true);
    expect(lookProductAvailable(product("none", { variants: [variant("none", 0)] }))).toBe(false);
  });

  it("shows 800 000 UZS for the two production dresses without delivery", () => {
    expect(lookBundleTotal([black, beige])).toBe(800_000);
    expect(lookBundleTotal([black, beige], new Set(["beige"]))).toBe(450_000);
    expect(lookBundleTotal([black, beige], new Set(["black", "beige"]))).toBe(0);
  });

  it("uses real variant ID and SKU, localized name, image and server price in the cart", () => {
    const chosen = lookVariantOptions(black).find((o) => o.size === "M")!;
    const item = cartItemFromVariant(black, chosen.variant, "ru");
    expect(item).toMatchObject({
      productId: "black",
      variantId: "v-black-m-black",
      sku: "SKU-black-m-black",
      size: "M",
      image: "/images/black.webp",
      unitPrice: 450_000,
      quantity: 1,
      name: "Чёрное классическое платье — ТЕСТ",
    });
    expect(cartItemFromVariant(black, chosen.variant, "uz").name).toBe(
      "Qora klassik ko‘ylak — TEST"
    );
  });

  it("uses the sale price when one is stored", () => {
    const discounted = product("sale", {
      base_price_uzs: 500_000,
      sale_price_uzs: 350_000,
      variants: [variant("sale", 2)],
    });
    expect(lookBundleTotal([discounted])).toBe(350_000);
  });
});
