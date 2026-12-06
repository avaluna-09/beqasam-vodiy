import type {
  FitPreference,
  SizeGuide,
  SizeGuideMeasurement,
  SizeRecommendation,
  SizeRecommendationInput,
} from "@/types";
import { compareSizes } from "@/lib/sizing/sort";

/**
 * Two-phase size recommendation.
 *
 * 1. Compatibility gate: a size is only allowed when every required garment
 *    measurement can physically accommodate the customer's body plus the
 *    ease required by the selected fit and garment type. Fabric stretch is
 *    applied only when it was explicitly stored for the guide; unknown
 *    stretch means zero stretch. Stretch widens the wearable upper bound, it
 *    never forces the garment to be worn stretched.
 * 2. Ranking: only compatible sizes are scored. Stock availability is applied
 *    before ranking, so an out-of-stock size can never replace a compatible
 *    size that is actually available — and an incompatible size is never
 *    suggested just because it is in stock.
 */

type MeasurementKey = "garment_chest_cm" | "garment_waist_cm" | "garment_hips_cm";
type BodyKey = "chest_cm" | "waist_cm" | "hips_cm";

interface FieldDef {
  key: MeasurementKey;
  body: BodyKey;
  ru: string;
  uz: string;
}

const FIELDS: FieldDef[] = [
  { key: "garment_chest_cm", body: "chest_cm", ru: "грудь", uz: "koʻkrak" },
  { key: "garment_waist_cm", body: "waist_cm", ru: "талия", uz: "bel" },
  { key: "garment_hips_cm", body: "hips_cm", ru: "бёдра", uz: "son" },
];

const FIT_RU: Record<FitPreference, string> = {
  relaxed: "свободная",
  regular: "обычная",
  fitted: "плотная",
};

const FIT_UZ: Record<FitPreference, string> = {
  relaxed: "boʻsh",
  regular: "oddiy",
  fitted: "tight",
};

interface EaseRange {
  min: number;
  max: number;
}

/** Ease is the gap between garment circumference and body circumference. */
const FIT_EASE: Record<FitPreference, EaseRange> = {
  fitted: { min: 0, max: 3 },
  regular: { min: 2, max: 6 },
  relaxed: { min: 5, max: 10 },
};

type GarmentKind = "dress" | "top" | "outerwear" | "bottoms" | "suit" | "general";

interface GarmentProfile {
  labelRu: string;
  labelUz: string;
  /** Measurements that must exist for a size to be considered at all. */
  required: MeasurementKey[];
  /** Extra ease for layering / construction, added to both fit bounds. */
  easeDelta: number;
}

const GARMENT_PROFILES: Record<GarmentKind, GarmentProfile> = {
  dress: {
    labelRu: "платье",
    labelUz: "koʻylak",
    required: ["garment_chest_cm", "garment_waist_cm", "garment_hips_cm"],
    easeDelta: 0,
  },
  top: {
    labelRu: "верхняя одежда / трикотаж",
    labelUz: "ustki kiyim / trikotaj",
    required: ["garment_chest_cm"],
    easeDelta: 0,
  },
  outerwear: {
    labelRu: "верхняя одежда",
    labelUz: "ustki kiyim",
    required: ["garment_chest_cm"],
    easeDelta: 2,
  },
  bottoms: {
    labelRu: "низ",
    labelUz: "pastki kiyim",
    required: ["garment_waist_cm", "garment_hips_cm"],
    easeDelta: 1,
  },
  suit: {
    labelRu: "костюм",
    labelUz: "kostyum",
    required: ["garment_chest_cm", "garment_waist_cm"],
    easeDelta: 1,
  },
  general: {
    labelRu: "одежда",
    labelUz: "kiyim",
    required: [],
    easeDelta: 0,
  },
};

export const NO_FIT_RU =
  "К сожалению, для ваших параметров подходящего размера нет. Обратитесь к консультанту";
export const NO_FIT_UZ =
  "Afsuski, sizning parametrlaringizga mos oʻlcham yoʻq. Maslahatchi bilan bogʻlaning";

interface ComparableField {
  field: FieldDef;
  garment: number;
  /** Garment circumference at the fabric's maximum stated stretch. */
  stretchedGarment: number;
  body: number;
  rawGap: number;
  effectiveGap: number;
  stretch: number;
  minEase: number;
  maxEase: number;
}

/** Guards floating-point comparisons such as 94 * 1.05 = 98.70000000000001. */
const EPS = 1e-9;

interface Candidate {
  row: SizeGuideMeasurement;
  size: string;
  profile: GarmentProfile;
  fit: FitPreference;
  stretch: number;
  fields: ComparableField[];
  score: number;
  heightMatched: boolean;
  confidence: "recommended" | "approximate";
}

function finiteInRange(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

function normalizeSize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

function resolveGarmentKind(value: string | null | undefined): GarmentKind {
  const raw = (value ?? "").toLocaleLowerCase("ru-RU");
  if (/(плать|dress|koʻylak|koylak|kuynek|libas)/u.test(raw)) return "dress";
  if (/(пальто|куртк|жакет|пуховик|плащ|парк|coat|jacket|outerwear|trench|parka)/u.test(raw)) {
    return "outerwear";
  }
  if (/(брюк|юбк|джинс|шорт|pants|trousers|skirt|jeans|shorts|шым|yubka|ishton)/u.test(raw)) {
    return "bottoms";
  }
  if (/(костюм|suit|kostyum)/u.test(raw)) return "suit";
  if (/(футбол|рубашк|блуз|свитер|топ|трикотаж|t-shirt|tshirt|shirt|blouse|sweater|knit|tee|top)/u.test(raw)) {
    return "top";
  }
  return "general";
}

function formatNumber(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function failure(
  status: "no_fit" | "out_of_stock",
  reasonRu: string,
  reasonUz: string
): SizeRecommendation {
  return {
    size: "",
    reason_ru: reasonRu,
    reason_uz: reasonUz,
    status,
    confidence: "approximate",
  };
}

function buildReason(candidate: Candidate, checkStock: boolean): { ru: string; uz: string } {
  const { profile, fit, stretch, fields, row } = candidate;
  const first = fields[0];
  const minEase = first.minEase;
  const maxEase = first.maxEase;

  const detailRu = fields.map(({ field, garment, stretchedGarment, rawGap }) => {
    const base = `${field.ru} ${formatNumber(garment)} см; запас ${formatNumber(rawGap)} см`;
    return stretch > 0 && stretchedGarment > garment + EPS
      ? `${base} (до ${formatNumber(stretchedGarment)} см при растяжении ${formatNumber(stretch)}%)`
      : base;
  });
  const detailUz = fields.map(({ field, garment, stretchedGarment, rawGap }) => {
    const base = `${field.uz} ${formatNumber(garment)} sm; zaxira ${formatNumber(rawGap)} sm`;
    return stretch > 0 && stretchedGarment > garment + EPS
      ? `${base} (${formatNumber(stretch)}% choʻzilishda ${formatNumber(stretchedGarment)} sm gacha)`
      : base;
  });

  if (candidate.heightMatched && row.height_min_cm != null && row.height_max_cm != null) {
    detailRu.push(`рост ${formatNumber(row.height_min_cm)}–${formatNumber(row.height_max_cm)} см`);
    detailUz.push(`boʻy ${formatNumber(row.height_min_cm)}–${formatNumber(row.height_max_cm)} sm`);
  }

  const stretchRu = stretch > 0
    ? `Эластичность ткани ${formatNumber(stretch)}% учтена как максимально возможное увеличение измерений; обязательным растяжением не является.`
    : "Эластичность ткани не указана — не учитывалась.";
  const stretchUz = stretch > 0
    ? `Mato elastikligi ${formatNumber(stretch)}% eng yuqori choʻzilish chegarasi sifatida hisobga olindi; majburiy choʻzilish emas.`
    : "Mato elastikligi koʻrsatilmagan — hisobga olinmadi.";
  const stockRu = checkStock ? " Размер есть в наличии." : "";
  const stockUz = checkStock ? " Oʻlcham mavjud." : "";

  return {
    ru: `Подбор по параметрам: ${fields.map((f) => f.field.ru).join(", ")}. Изделие: ${detailRu.join("; ")}. Тип изделия: ${profile.labelRu}. Требуемый запас при посадке «${FIT_RU[fit]}»: ${formatNumber(minEase)}–${formatNumber(maxEase)} см. ${stretchRu}${stockRu}`,
    uz: `Mezonlar: ${fields.map((f) => f.field.uz).join(", ")}. Mahsulot: ${detailUz.join("; ")}. Mahsulot turi: ${profile.labelUz}. ${FIT_UZ[fit]} oʻtirish uchun kerakli zaxira: ${formatNumber(minEase)}–${formatNumber(maxEase)} sm. ${stretchUz}${stockUz}`,
  };
}

export function recommendSize(
  input: SizeRecommendationInput,
  guides: SizeGuide[]
): SizeRecommendation {
  const fit: FitPreference =
    input.fit === "fitted" || input.fit === "relaxed" || input.fit === "regular"
      ? input.fit
      : "regular";
  const baseEase = FIT_EASE[fit];
  const available = input.available_sizes
    ?.map(normalizeSize)
    .filter(Boolean) ?? [];
  const checkStock = Array.isArray(input.available_sizes);
  const availableSet = new Set(available);

  const bodyHeight = finiteInRange(input.height_cm, 120, 230);
  const candidates: Candidate[] = [];

  for (const guide of guides) {
    const kind = resolveGarmentKind(guide.garment_type);
    const profile = GARMENT_PROFILES[kind];
    const stretch = finiteInRange(guide.stretch_percent, 0, 50) ?? 0;
    const minEase = baseEase.min + profile.easeDelta;
    const maxEase = baseEase.max + profile.easeDelta;

    for (const row of guide.measurements ?? []) {
      if (!row.size_label?.trim()) continue;

      const comparable: ComparableField[] = [];
      let hasIncompatibleField = false;
      for (const field of FIELDS) {
        const body = finiteInRange(input[field.body], 40, 250);
        const garment = finiteInRange(row[field.key], 30, 250);
        if (body == null || garment == null) continue;

        const stretchedGarment = garment * (1 + stretch / 100);
        const rawGap = garment - body;

        // Stretch is a CAPABILITY, not a forced expansion: the garment can be
        // worn anywhere between its measured size and its fully stretched
        // size. It fits when that interval intersects the ease interval
        // required by the selected fit, i.e. [body + minEase, body + maxEase].
        // A positive stretch can therefore rescue a slightly tight garment,
        // but it can never make an already too-loose garment acceptable and
        // can never make a garment that cannot reach minEase acceptable.
        const tooLoose = garment > body + maxEase + EPS;
        const tooTight = stretchedGarment < body + minEase - EPS;
        if (tooLoose || tooTight) {
          // A supplied measurement that cannot fit blocks the size even when
          // that field is optional for the garment type.
          hasIncompatibleField = true;
          continue;
        }
        // Unstretched ease is the honest number to show and to rank by; if
        // stretch is needed to reach minEase, the effective ease is minEase.
        const effectiveGap = Math.max(rawGap, minEase);
        comparable.push({
          field,
          garment,
          stretchedGarment,
          body,
          rawGap,
          effectiveGap,
          stretch,
          minEase,
          maxEase,
        });
      }

      const comparableKeys = new Set(comparable.map((item) => item.field.key));
      const missingRequired = profile.required.some((key) => !comparableKeys.has(key));
      if (hasIncompatibleField || missingRequired || comparable.length === 0) continue;

      let heightMatched = false;
      if (bodyHeight != null) {
        const min = finiteInRange(row.height_min_cm, 100, 230);
        const max = finiteInRange(row.height_max_cm, 100, 230);
        if (min != null && max != null && min <= max) {
          if (bodyHeight < min || bodyHeight > max) continue;
          heightMatched = true;
        }
      }

      let score = 0;
      for (const item of comparable) {
        const ideal = (item.minEase + item.maxEase) / 2;
        score += Math.abs(item.effectiveGap - ideal);
      }
      if (bodyHeight != null) {
        const min = finiteInRange(row.height_min_cm, 100, 230);
        const max = finiteInRange(row.height_max_cm, 100, 230);
        if (min != null && max != null && min <= max) {
          score += Math.abs(bodyHeight - (min + max) / 2) / 5;
        }
      }

      const confidence: Candidate["confidence"] =
        comparable.length >= 2 || (comparable.length >= 1 && heightMatched)
          ? "recommended"
          : "approximate";

      candidates.push({
        row,
        size: normalizeSize(row.size_label),
        profile,
        fit,
        stretch,
        fields: comparable,
        score,
        heightMatched,
        confidence,
      });
    }
  }

  if (!candidates.length) {
    return failure("no_fit", NO_FIT_RU, NO_FIT_UZ);
  }

  const inStock = checkStock
    ? candidates.filter((candidate) => availableSet.has(candidate.size))
    : candidates;

  if (!inStock.length) {
    const closest = [...candidates].sort(
      (a, b) => a.score - b.score || compareSizes(a.size, b.size)
    )[0];
    return failure(
      "out_of_stock",
      `Подходящий размер ${closest.size} есть, но отсутствует в наличии. Обратитесь к консультанту`,
      `${closest.size} oʻlchami mavjud, ammo hozirda yoʻq. Maslahatchi bilan bogʻlaning`
    );
  }

  const chosen = [...inStock].sort(
    (a, b) => a.score - b.score || compareSizes(a.size, b.size)
  )[0];
  const reason = buildReason(chosen, checkStock);

  return {
    size: chosen.row.size_label,
    reason_ru: reason.ru,
    reason_uz: reason.uz,
    status: chosen.confidence,
    confidence: chosen.confidence,
    measurements: chosen.row,
  };
}

/** True when at least one guide row contains valid garment measurements. */
export function hasUsableMeasurements(guides: SizeGuide[]): boolean {
  return guides.some((guide) =>
    (guide.measurements ?? []).some((row) =>
      FIELDS.some((field) => finiteInRange(row[field.key], 30, 250) != null) ||
      (finiteInRange(row.height_min_cm, 100, 230) != null &&
        finiteInRange(row.height_max_cm, 100, 230) != null)
    )
  );
}
