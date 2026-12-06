import type { Outfit, Product } from "@/types";
import { effectivePrice, totalStock } from "@/types";

/**
 * Honest automatic "complete the look" suggestions.
 *
 * A look is built only from genuine complementary categories (a dress gets a
 * blazer/cardigan, shoes, a bag and accessories — never another dress). Gender
 * and category compatibility are hard gates; style, season, colour and price
 * are ranking signals used only when the data actually exists. Unknown or
 * incompatible products are dropped rather than added as filler, and a single
 * real match is still a valid (small) look.
 */

export type LookRole =
  | "dress"
  | "outerwear"
  | "cardigan"
  | "shoes"
  | "bags"
  | "accessories"
  | "suit"
  | "tops"
  | "bottoms"
  | "other";

const ROLE_PATTERNS: ReadonlyArray<readonly [LookRole, RegExp]> = [
  ["dress", /плать|платте|сукня|dress|koylak|ko‘ylak|koylek|libba/i],
  ["outerwear", /жакет|blazer|блейзер|пальто|куртк|плащ|coat|jacket|zhaket|jaket|palto|kurk/i],
  ["cardigan", /кардиган|свитер|трикотаж|джемпер|cardigan|sweater|knit|triko|sviter|djemper/i],
  ["shoes", /обув|ботинк|сапог|туфл|кроссовк|сандал|shoe|boot|sneaker|sandal|poyabzal|botinka|ked\b/i],
  ["bags", /сумк|клатч|рюкзак|bag|handbag|clutch|backpack|sumka/i],
  ["accessories", /аксессуар|пояс|ремень|шарф|серьг|украш|бижутер|очк|accessor|belt|scarf|jewel|sharf|remen/i],
  ["suit", /костюм|комплект|suit|kostyum/i],
  ["tops", /блуз|рубашк|футболк|топ\b|blouse|shirt|t-shirt|\btee\b|top\b|bluz/i],
  ["bottoms", /брюк|юбк|джинс|штан|trouser|pants|skirt|jean|shorts/i],
];

/** Complementary categories for each role. Same-category alternatives are excluded. */
const COMPLEMENT_ROLES: Readonly<Record<LookRole, readonly LookRole[]>> = {
  dress: ["outerwear", "cardigan", "shoes", "bags", "accessories"],
  suit: ["outerwear", "cardigan", "shoes", "bags", "accessories"],
  outerwear: ["dress", "suit", "tops", "bottoms", "cardigan", "shoes", "bags", "accessories"],
  cardigan: ["dress", "suit", "tops", "bottoms", "shoes", "bags", "accessories"],
  tops: ["bottoms", "outerwear", "cardigan", "shoes", "bags", "accessories"],
  bottoms: ["tops", "outerwear", "cardigan", "shoes", "bags", "accessories"],
  shoes: ["dress", "suit", "tops", "bottoms", "outerwear", "bags", "accessories"],
  bags: ["dress", "suit", "tops", "bottoms", "outerwear", "cardigan", "shoes", "accessories"],
  accessories: ["dress", "suit", "tops", "bottoms", "outerwear", "cardigan", "shoes", "bags"],
  // Without a recognisable garment type we cannot claim compatibility.
  other: [],
};

const NEUTRAL_COLOURS = [
  "black", "white", "ivory", "cream", "beige", "camel", "grey", "gray", "silver",
  "gold", "champagne", "brown", "taupe", " graphite", "чёрн", "черн", "бел", "беж",
  "сер", "коричнев", "шампан", "золот", "серебр", "айвори", "кэмел", "графит", "нюд",
].map((value) => value.trim());

const LOG_PRICE_BAND = Math.log(1.6);

function matchRole(text: string): LookRole {
  for (const [role, pattern] of ROLE_PATTERNS) if (pattern.test(text)) return role;
  return "other";
}

/** Category is authoritative; the product name is only a fallback. */
export function lookRole(product: Product): LookRole {
  const category = [product.category?.slug, product.category?.name_ru, product.category?.name_uz]
    .filter(Boolean)
    .join(" ");
  const categoryRole = matchRole(category);
  if (categoryRole !== "other") return categoryRole;
  return matchRole([product.slug, product.name_ru, product.name_uz].filter(Boolean).join(" "));
}

function tokens(value: string | null | undefined): string[] {
  if (!value) return [];
  return value.toLowerCase().split(/[^a-zа-яё‘’0-9]+/iu).filter(Boolean);
}

function metadata(value: string | null | undefined): string[] {
  return tokens(value);
}

function matchesAny(values: readonly string[], candidate: readonly string[]): boolean {
  return values.some((value) => candidate.includes(value));
}

/** Colours of variants that can actually be bought. */
function availableColours(product: Product): string[] {
  const colours = (product.variants ?? [])
    .filter((variant) => variant.stock_quantity > 0)
    .flatMap((variant) => tokens(variant.color_name));
  return [...new Set(colours)];
}

function colourDistance(current: Product, candidate: Product): number {
  const a = [...new Set([...(tokens((current as { color?: string | null }).color)), ...availableColours(current)])];
  const b = [...new Set([...(tokens((candidate as { color?: string | null }).color)), ...availableColours(candidate)])];
  if (!a.length || !b.length) return 0;
  if (matchesAny(a, b)) return 0;
  if (a.some((c) => NEUTRAL_COLOURS.some((n) => c.startsWith(n))) ||
      b.some((c) => NEUTRAL_COLOURS.some((n) => c.startsWith(n)))) return 0;
  return 1;
}

function metadataDistance(
  current: Product,
  candidate: Product,
  outfits: readonly Outfit[]
): number {
  const styleA = metadata((current as { style?: string | null }).style);
  const styleB = metadata((candidate as { style?: string | null }).style);
  const seasonA = metadata((current as { season?: string | null }).season);
  const seasonB = metadata((candidate as { season?: string | null }).season);
  let distance = 0;
  if (styleA.length && styleB.length && !matchesAny(styleA, styleB)) distance += 1.5;
  if (seasonA.length && seasonB.length && !matchesAny(seasonA, seasonB)) distance += 0.75;

  // Manual looks are the only source of style/season metadata in the current
  // schema. A stylist-approved pairing is a strong positive signal; a look
  // with a clearly different style/season is a mild negative one.
  const shared = outfits.filter(
    (outfit) =>
      outfit.is_active &&
      outfit.items?.some((item) => item.product_id === current.id) &&
      outfit.items?.some((item) => item.product_id === candidate.id)
  );
  if (shared.length) return distance - 1.5;
  const related = outfits.filter(
    (outfit) =>
      outfit.is_active &&
      (outfit.items?.some((item) => item.product_id === current.id) ||
        outfit.items?.some((item) => item.product_id === candidate.id))
  );
  for (const outfit of related) {
    const outfitStyle = metadata(outfit.style);
    const outfitSeason = metadata(outfit.season);
    if (styleA.length && outfitStyle.length && !matchesAny(styleA, outfitStyle)) distance += 0.5;
    if (seasonA.length && outfitSeason.length && !matchesAny(seasonA, outfitSeason)) distance += 0.25;
  }
  return distance;
}

interface Candidate {
  product: Product;
  distance: number;
  priceDistance: number;
}

function usable(current: Product, product: Product): boolean {
  if (!product?.id || product.id === current.id) return false;
  if (!product.is_active || product.category?.is_active === false) return false;
  if (product.gender !== current.gender) return false;
  if (totalStock(product) <= 0) return false;
  return Number.isFinite(effectivePrice(product)) && effectivePrice(product) > 0;
}

function dedupe(candidates: readonly Product[]): Product[] {
  const unique = new Map<string, Product>();
  for (const candidate of candidates) {
    if (candidate?.id && !unique.has(candidate.id)) unique.set(candidate.id, candidate);
  }
  return [...unique.values()];
}

function rank(scored: Candidate[], limit: number): Product[] {
  scored.sort(
    (a, b) =>
      a.distance - b.distance ||
      a.priceDistance - b.priceDistance ||
      a.product.slug.localeCompare(b.product.slug) ||
      a.product.id.localeCompare(b.product.id)
  );
  if (Number.isInteger(limit) && limit < 1) return [];
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 12) : 3;
  return scored.slice(0, safeLimit).map((entry) => entry.product);
}

/**
 * Complementary items only. Returns as few as one honest match; never fills the
 * set with an alternative dress or an unrecognisable product.
 */
export function recommendCompleteLook(
  current: Product,
  candidates: Product[],
  limit = 3,
  outfits: readonly Outfit[] = []
): Product[] {
  const currentPrice = effectivePrice(current);
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return [];
  const currentRole = lookRole(current);
  const allowedRoles = COMPLEMENT_ROLES[currentRole];
  if (!allowedRoles.length) return [];

  const scored: Candidate[] = [];
  for (const product of dedupe(candidates)) {
    if (!usable(current, product)) continue;
    const role = lookRole(product);
    if (!allowedRoles.includes(role)) continue;
    const priceDistance = Math.abs(Math.log(effectivePrice(product) / currentPrice));
    const distance =
      metadataDistance(current, product, outfits) +
      colourDistance(current, product) +
      (priceDistance > LOG_PRICE_BAND ? 1.25 : 0) +
      priceDistance * 0.25;
    scored.push({ product, distance, priceDistance });
  }
  return rank(scored, limit);
}

/**
 * Same-category / style alternatives belong next to the product, never inside
 * the automatically assembled look. `excludedIds` keeps the two sections from
 * repeating the same item.
 */
export function recommendSimilarProducts(
  current: Product,
  candidates: Product[],
  limit = 4,
  excludedIds: readonly string[] = [],
  outfits: readonly Outfit[] = []
): Product[] {
  const currentPrice = effectivePrice(current);
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return [];
  const excluded = new Set(excludedIds);
  const currentRole = lookRole(current);
  const currentStyle = metadata((current as { style?: string | null }).style);
  const currentSeason = metadata((current as { season?: string | null }).season);

  const scored: Candidate[] = [];
  for (const product of dedupe(candidates)) {
    if (!usable(current, product) || excluded.has(product.id)) continue;
    const sameCategory =
      Boolean(current.category_id) && product.category_id === current.category_id;
    const sameRole = currentRole !== "other" && lookRole(product) === currentRole;
    const styleMatch = currentStyle.length > 0 && matchesAny(currentStyle, metadata((product as { style?: string | null }).style));
    const seasonMatch = currentSeason.length > 0 && matchesAny(currentSeason, metadata((product as { season?: string | null }).season));
    if (!sameCategory && !sameRole && !styleMatch && !seasonMatch) continue;
    const priceDistance = Math.abs(Math.log(effectivePrice(product) / currentPrice));
    const distance =
      (sameCategory ? 0 : 1) +
      (sameRole ? 0 : 0.5) +
      (styleMatch ? 0 : 0.5) +
      (seasonMatch ? 0 : 0.25) +
      metadataDistance(current, product, outfits) * 0.25 +
      colourDistance(current, product) * 0.25 +
      (priceDistance > LOG_PRICE_BAND ? 0.5 : 0) +
      priceDistance * 0.25;
    scored.push({ product, distance, priceDistance });
  }
  return rank(scored, limit);
}
