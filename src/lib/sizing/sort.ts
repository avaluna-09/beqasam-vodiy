/** Shared size order used by the storefront, admin lists and size guides. */
export const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"] as const;

function normalized(value: string): string {
  return value.trim().toUpperCase();
}

export function sizeRank(value: string): number {
  const index = SIZE_ORDER.indexOf(normalized(value) as (typeof SIZE_ORDER)[number]);
  return index < 0 ? SIZE_ORDER.length : index;
}

/** XS → S → M → L → XL → XXL, then unknown sizes alphabetically. */
export function compareSizes(a: string, b: string): number {
  return sizeRank(a) - sizeRank(b) || normalized(a).localeCompare(normalized(b));
}

export function sortSizes<T extends string>(values: readonly T[]): T[] {
  return [...values].sort(compareSizes);
}

/** Sorts guide rows by size label, keeping the admin order only as a tie-breaker. */
export function sortSizeRows<T extends { size_label: string; sort_order?: number | null }>(
  rows: readonly T[]
): T[] {
  return [...rows].sort(
    (a, b) => compareSizes(a.size_label, b.size_label) || (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
}
