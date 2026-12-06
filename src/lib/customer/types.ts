import type { Product } from "@/types";
import { effectivePrice, totalStock } from "@/types";

/** Minimal serializable product shape used by favorites/recent drawers. */
export interface CustomerListProduct {
  id: string;
  slug: string;
  name_ru: string;
  name_uz: string;
  image: string | null;
  price: number;
  /** current stock, resolved with the catalog — never trusted from the client */
  available: boolean;
}

export function toCustomerListProduct(product: Product): CustomerListProduct | null {
  if (!product.is_active || !product.id || !product.slug) return null;
  const price = effectivePrice(product);
  if (!Number.isFinite(price) || price <= 0) return null;
  return {
    id: product.id,
    slug: product.slug,
    name_ru: product.name_ru,
    name_uz: product.name_uz,
    image: product.images?.[0]?.url ?? null,
    price,
    available: totalStock(product) > 0,
  };
}
