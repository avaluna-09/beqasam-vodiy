import type { CatalogFilters, Gender } from "@/types";
import type { CatalogState } from "@/components/products/catalog-view";

type SearchParams = Record<string, string | string[] | undefined>;

function str(params: SearchParams, key: string): string | undefined {
  const v = params[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() ? s.trim() : undefined;
}

export function parseCatalogParams(params: SearchParams, lockGender?: Gender) {
  const genderRaw = lockGender ?? str(params, "gender");
  const gender: Gender | undefined =
    genderRaw === "women" || genderRaw === "men" ? genderRaw : undefined;

  const state: CatalogState = {
    gender,
    category: str(params, "category"),
    size: str(params, "size"),
    color: str(params, "color"),
    priceMin: str(params, "priceMin"),
    priceMax: str(params, "priceMax"),
    inStock: str(params, "inStock") === "1",
    search: str(params, "search"),
    sort: str(params, "sort"),
    page: Number(str(params, "page") ?? 1) || 1,
  };

  const sort = state.sort === "price_asc" || state.sort === "price_desc" ? state.sort : "newest";

  const filters: CatalogFilters = {
    gender,
    category: state.category,
    size: state.size,
    color: state.color,
    priceMin: state.priceMin ? Number(state.priceMin) : undefined,
    priceMax: state.priceMax ? Number(state.priceMax) : undefined,
    inStockOnly: state.inStock || undefined,
    search: state.search,
    sort,
    page: state.page,
    perPage: 12,
  };

  return { state, filters };
}

/** Distinct colors present in a product list (for filter swatches). */
export function collectColors(products: { variants?: { color_name: string; color_hex: string }[] }[]) {
  const map = new Map<string, string>();
  for (const p of products) {
    for (const v of p.variants ?? []) {
      if (!map.has(v.color_hex)) map.set(v.color_hex, v.color_name);
    }
  }
  return [...map.entries()].map(([hex, name]) => ({ hex, name }));
}