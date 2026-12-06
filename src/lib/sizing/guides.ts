import type { SizeGuide } from "@/types";

/**
 * A guide may target a product OR a category — the admin form always leaves
 * the other field null. Looking up both IDs must therefore be an OR match,
 * never an AND match, otherwise a valid guide is invisible on the storefront.
 */
export function matchesSizeGuide(
  guide: Pick<SizeGuide, "is_active" | "product_id" | "category_id">,
  productId?: string,
  categoryId?: string
): boolean {
  if (!guide.is_active) return false;
  if (!productId && !categoryId) return true;
  return Boolean(
    (productId && guide.product_id === productId) ||
      (categoryId && guide.category_id === categoryId)
  );
}

/**
 * A product's own guide wins over the category guide. The storefront lookup
 * intentionally returns both, so the page must narrow the set before passing
 * it to the finder and the size table; otherwise category rows could compete
 * with (and even outrank) the individual grid for the same product.
 */
export function pickEffectiveGuides(guides: SizeGuide[], productId: string): SizeGuide[] {
  const own = guides.filter(
    (guide) => guide.product_id === productId && guide.is_active !== false
  );
  if (own.length) return own;
  return guides.filter(
    (guide) => guide.product_id == null && guide.category_id != null && guide.is_active !== false
  );
}
