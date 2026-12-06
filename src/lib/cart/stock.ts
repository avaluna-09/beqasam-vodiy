import type { Locale } from "@/lib/i18n/config";
import type { CartItem, ProductVariant } from "@/types";

/**
 * Checkout validation and the order RPC accept at most 20 units per variant.
 * The real stock is always a second, stricter limit.
 */
export const MAX_CART_QUANTITY = 20;

/** Minimal shape returned by /api/cart/validate. */
export interface CartSnapshot {
  variantId: string;
  available: boolean;
  stock: number;
  /** Server-confirmed cap for this variant (stock capped by checkout limit). */
  maxQuantity?: number;
  /** Whether the submitted quantity fits the current stock. */
  sufficient?: boolean;
  unitPrice: number | null;
  name_ru?: string;
  name_uz?: string;
  image?: string | null;
}

/** Normalise a stock value from the database or from an old localStorage cart. */
export function normalizedStock(stock: number | null | undefined): number {
  if (typeof stock !== "number" || !Number.isFinite(stock)) return 0;
  return Math.max(0, Math.min(MAX_CART_QUANTITY, Math.floor(stock)));
}

/**
 * Maximum quantity allowed for one variant in the cart.
 * Unknown stock (legacy cart item) means it must not be increased until the
 * server confirms the current value.
 */
export function cartQuantityLimit(stock: number | undefined, current = 0): number {
  if (stock === undefined) return Math.max(0, Math.min(MAX_CART_QUANTITY, current));
  return normalizedStock(stock);
}

/** Clamp a requested quantity to the real stock already accounting for the cart. */
export function clampCartQuantity(
  quantity: number,
  stock: number | undefined,
  existing = 0
): number {
  const limit = cartQuantityLimit(stock, existing);
  const requested = Number.isFinite(quantity) ? Math.floor(quantity) : 0;
  return Math.max(0, Math.min(requested, limit));
}

/** Be conservative when two sources (page and server) both know the stock. */
export function mergeKnownStock(
  existing: number | undefined,
  incoming: number | undefined
): number | undefined {
  const known = [existing, incoming].filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value)
  );
  return known.length ? Math.min(...known.map((value) => Math.floor(value))) : undefined;
}

/** Units of this variant that can still be added right now. */
export function remainingStock(stock: number | undefined, inCart = 0): number {
  return Math.max(0, normalizedStock(stock) - Math.max(0, Math.floor(inCart)));
}

export interface VariantChoice {
  variant: ProductVariant;
  remaining: number;
}

/**
 * Exact variants of one size with their remaining stock. Callers must present
 * every colour explicitly: an exhausted colour is disabled, never silently
 * replaced by another one.
 */
export function variantChoices(
  variants: readonly ProductVariant[],
  size: string,
  cartQuantities: ReadonlyMap<string, number> = new Map()
): VariantChoice[] {
  return variants
    .filter((variant) => variant.size === size)
    .map((variant) => ({
      variant,
      remaining: remainingStock(variant.stock_quantity, cartQuantities.get(variant.id) ?? 0),
    }))
    .sort(
      (a, b) =>
        a.variant.color_name.localeCompare(b.variant.color_name) ||
        a.variant.sku.localeCompare(b.variant.sku)
    );
}

export type QuickVariantChoice =
  | { kind: "add"; variant: ProductVariant }
  | { kind: "choose"; options: VariantChoice[] }
  | { kind: "unavailable" };

/**
 * Quick-add decision. A size offered in several colours always requires an
 * explicit choice of the exact variant — even when only one colour still has
 * stock. Falling back to it automatically would silently change the customer's
 * selection.
 */
export function quickVariantChoice(
  variants: readonly ProductVariant[],
  size: string,
  cartQuantities: ReadonlyMap<string, number> = new Map()
): QuickVariantChoice {
  const options = variantChoices(variants, size, cartQuantities);
  if (options.length === 0) return { kind: "unavailable" };
  if (options.length === 1) {
    return options[0].remaining > 0
      ? { kind: "add", variant: options[0].variant }
      : { kind: "unavailable" };
  }
  return { kind: "choose", options };
}

/** A checkout is only safe when every item has confirmed, sufficient stock. */
export function cartItemWithinStock(item: CartItem): boolean {
  return (
    item.quantity > 0 &&
    item.stock !== undefined &&
    normalizedStock(item.stock) > 0 &&
    item.quantity <= normalizedStock(item.stock)
  );
}

export function cartWithinStock(items: readonly CartItem[]): boolean {
  return items.length > 0 && items.every(cartItemWithinStock);
}

export interface CartSyncResult {
  items: CartItem[];
  removed: number;
  limited: number;
}

/** Apply server-confirmed snapshots to a cart, clamping to real stock. */
export function applyCartSnapshots(
  items: readonly CartItem[],
  snapshots: readonly CartSnapshot[],
  locale: Locale
): CartSyncResult {
  const byId = new Map(snapshots.map((snapshot) => [snapshot.variantId, snapshot]));
  let removed = 0;
  let limited = 0;

  const next = items.flatMap((item): CartItem[] => {
    const snapshot = byId.get(item.variantId);
    if (!snapshot) {
      // Not in the DB (any more): keep it visible but block checkout.
      return [{ ...item, stock: 0 }];
    }
    if (!snapshot.available || snapshot.unitPrice == null || snapshot.stock <= 0) {
      removed += 1;
      return [];
    }
    const stock = normalizedStock(snapshot.stock);
    const quantity = clampCartQuantity(item.quantity, stock);
    if (quantity < item.quantity) limited += 1;
    const name = locale === "uz" ? snapshot.name_uz : snapshot.name_ru;
    return [
      {
        ...item,
        stock,
        quantity,
        unitPrice: snapshot.unitPrice,
        name: name ?? item.name,
        image: snapshot.image ?? item.image,
      },
    ];
  });

  return { items: next, removed, limited };
}
