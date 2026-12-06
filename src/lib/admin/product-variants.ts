import type { VariantInput } from "@/lib/db/repository";
import { slugify } from "@/lib/utils";

/** Server-side shape accepted from the product editor. Empty SKU means "generate". */
export interface ProductVariantDraft {
  sku: string;
  size: string;
  color_name: string;
  color_hex: string;
  stock_quantity: number;
}

export interface VariantSkuContext {
  productId: string;
  /** Actual product slug, unique across all products. */
  slug: string;
  name: string;
  /** SKUs used by other products; the current product's old SKUs are reusable. */
  reservedSkus: Set<string>;
}

const MAX_SKU_LENGTH = 60;

function token(value: string, maxLength: number): string {
  const cleaned = slugify(value).replace(/[^a-z0-9-]/gi, "").toUpperCase().slice(0, maxLength);
  return cleaned || "ITEM";
}

/**
 * Human-readable but collision-safe SKU for an empty SKU field.
 * Includes the product id so two products with the same name never share a SKU,
 * and the full hex so two colours with a similar prefix never collide either.
 */
export function generateAutoSku(
  variant: Pick<ProductVariantDraft, "size" | "color_hex">,
  context: VariantSkuContext,
  collisionSuffix = ""
): string {
  const idPart = token(context.productId, 8).slice(-8) || "PRODUCT";
  const body = [
    token(context.slug || context.name, 20),
    token(variant.size, 8),
    variant.color_hex.replace("#", "").toUpperCase(),
    idPart,
  ].join("-") + collisionSuffix;
  const prefix = token(context.name, Math.max(1, MAX_SKU_LENGTH - body.length - 1));
  return `${prefix}-${body}`.slice(0, MAX_SKU_LENGTH);
}

/**
 * Keeps manual SKUs untouched, generates missing ones, and rejects duplicates
 * before the write reaches Supabase where `sku` is globally unique.
 */
export function buildVariantInputs(
  variants: ProductVariantDraft[],
  context: VariantSkuContext
): { ok: true; variants: VariantInput[] } | { ok: false; error: string } {
  const used = new Set(context.reservedSkus);
  const result: VariantInput[] = [];

  for (const variant of variants) {
    if (variant.sku && used.has(variant.sku)) {
      return { ok: false, error: "Артикул (SKU) должен быть уникальным" };
    }

    let sku = variant.sku || generateAutoSku(variant, context);
    let counter = 2;
    while (used.has(sku)) {
      sku = generateAutoSku(variant, context, `-${counter++}`);
    }

    used.add(sku);
    result.push({ ...variant, sku });
  }

  return { ok: true, variants: result };
}
