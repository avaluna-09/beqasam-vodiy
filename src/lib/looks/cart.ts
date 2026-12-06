import type { Locale } from "@/lib/i18n/config";
import { remainingStock } from "@/lib/cart/stock";
import { compareSizes } from "@/lib/sizing/sort";
import { effectivePrice, type CartItem, type Product, type ProductVariant } from "@/types";

/** A single selectable size/colour combination of a look product. */
export interface LookVariantOption {
  key: string;
  variant: ProductVariant;
  size: string;
  color: string;
  colorHex: string;
  sku: string;
  stock: number;
  /** Units still available for this shopper after the cart is accounted for. */
  remaining: number;
  available: boolean;
}

/**
 * Never pick a variant for the shopper: expose every real variant, mark the
 * sold-out ones as disabled and let the shopper choose explicitly.
 */
export function lookVariantOptions(
  product: Product,
  cartQuantities: ReadonlyMap<string, number> = new Map()
): LookVariantOption[] {
  return [...(product.variants ?? [])]
    .sort(
      (a, b) =>
        compareSizes(a.size, b.size) ||
        a.color_name.localeCompare(b.color_name) ||
        a.sku.localeCompare(b.sku)
    )
    .map((variant) => {
      const remaining = remainingStock(
        variant.stock_quantity,
        cartQuantities.get(variant.id) ?? 0
      );
      return {
        key: variant.id,
        variant,
        size: variant.size,
        color: variant.color_name,
        colorHex: variant.color_hex,
        sku: variant.sku,
        stock: Math.max(0, variant.stock_quantity),
        remaining,
        available: remaining > 0,
      };
    });
}

export function lookProductAvailable(
  product: Product,
  cartQuantities: ReadonlyMap<string, number> = new Map()
): boolean {
  return (product.variants ?? []).some(
    (variant) => remainingStock(variant.stock_quantity, cartQuantities.get(variant.id) ?? 0) > 0
  );
}

/** One item per included product; no delivery, no invented discounts. */
export function lookBundleTotal(
  products: Product[],
  excluded: ReadonlySet<string> = new Set()
): number {
  return products.reduce(
    (sum, product) => sum + (excluded.has(product.id) ? 0 : effectivePrice(product)),
    0
  );
}

export function cartItemFromVariant(
  product: Product,
  variant: ProductVariant,
  locale: Locale
): CartItem {
  const image = [...(product.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
  return {
    productId: product.id,
    variantId: variant.id,
    sku: variant.sku,
    slug: product.slug,
    name: locale === "uz" ? product.name_uz : product.name_ru,
    image: image?.url ?? "",
    size: variant.size,
    color: variant.color_name,
    colorHex: variant.color_hex,
    unitPrice: effectivePrice(product),
    stock: variant.stock_quantity,
    quantity: 1,
  };
}
