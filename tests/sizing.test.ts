import { describe, expect, it } from "vitest";
import {
  NO_FIT_RU,
  hasUsableMeasurements,
  recommendSize,
} from "@/lib/sizing/recommend";
import { matchesSizeGuide, pickEffectiveGuides } from "@/lib/sizing/guides";
import { sortSizeRows, sortSizes } from "@/lib/sizing/sort";
import type { SizeGuide, SizeGuideMeasurement } from "@/types";

function measurement(
  overrides: Partial<SizeGuideMeasurement> & { size_label: string }
): SizeGuideMeasurement {
  return {
    id: overrides.size_label,
    guide_id: "g1",
    garment_chest_cm: null,
    garment_waist_cm: null,
    garment_hips_cm: null,
    garment_length_cm: null,
    height_min_cm: null,
    height_max_cm: null,
    sort_order: 0,
    ...overrides,
  };
}

function guide(
  measurements: SizeGuideMeasurement[],
  overrides: Partial<SizeGuide> = {}
): SizeGuide {
  return {
    id: "g1",
    product_id: "p1",
    category_id: null,
    name_ru: "Женская одежда",
    name_uz: "Ayollar kiyimi",
    garment_type: "dress",
    fit_notes_ru: "",
    fit_notes_uz: "",
    is_active: true,
    measurements,
    ...overrides,
  };
}

/** Production grid reported in the bug: S/M/L with 2 cm ease for the fitting cases. */
const productionGuides = [
  guide([
    measurement({
      size_label: "S",
      garment_chest_cm: 88,
      garment_waist_cm: 72,
      garment_hips_cm: 96,
      height_min_cm: 155,
      height_max_cm: 165,
      sort_order: 0,
    }),
    measurement({
      size_label: "M",
      garment_chest_cm: 94,
      garment_waist_cm: 78,
      garment_hips_cm: 102,
      height_min_cm: 160,
      height_max_cm: 170,
      sort_order: 1,
    }),
    measurement({
      size_label: "L",
      garment_chest_cm: 100,
      garment_waist_cm: 84,
      garment_hips_cm: 108,
      height_min_cm: 165,
      height_max_cm: 175,
      sort_order: 2,
    }),
  ]),
];

describe("physical compatibility gate", () => {
  it("recommends S for fitting parameters", () => {
    const result = recommendSize(
      { chest_cm: 86, waist_cm: 70, hips_cm: 94, height_cm: 160, fit: "regular" },
      productionGuides
    );
    expect(result.status).toBe("recommended");
    expect(result.size).toBe("S");
    expect(result.reason_ru).toContain("запас 2 см");
    expect(result.reason_ru).toContain("2–6 см");
    expect(result.reason_ru).not.toContain("запас 3 см");
  });

  it("recommends M for fitting parameters", () => {
    const result = recommendSize(
      { chest_cm: 92, waist_cm: 76, hips_cm: 100, height_cm: 165, fit: "regular" },
      productionGuides
    );
    expect(result.status).toBe("recommended");
    expect(result.size).toBe("M");
  });

  it("recommends L for fitting parameters", () => {
    const result = recommendSize(
      { chest_cm: 98, waist_cm: 82, hips_cm: 106, height_cm: 170, fit: "regular" },
      productionGuides
    );
    expect(result.status).toBe("recommended");
    expect(result.size).toBe("L");
  });

  it("rejects parameters above the largest size instead of ranking L", () => {
    const result = recommendSize(
      { chest_cm: 120, waist_cm: 110, hips_cm: 130, height_cm: 180, fit: "regular" },
      productionGuides
    );
    expect(result.status).toBe("no_fit");
    expect(result.size).toBe("");
    expect(result.reason_ru).toBe(NO_FIT_RU);
  });

  it("rejects parameters below the smallest size", () => {
    const result = recommendSize(
      { chest_cm: 60, waist_cm: 50, hips_cm: 70, height_cm: 150, fit: "regular" },
      productionGuides
    );
    expect(result.status).toBe("no_fit");
  });

  it("rejects a size when one circumference exceeds the garment substantially", () => {
    const result = recommendSize(
      { chest_cm: 86, waist_cm: 70, hips_cm: 125, height_cm: 160, fit: "regular" },
      productionGuides
    );
    expect(result.status).toBe("no_fit");
  });

  it("does not cache a previous recommendation when parameters change", () => {
    const first = recommendSize(
      { chest_cm: 86, waist_cm: 70, hips_cm: 94, height_cm: 160, fit: "regular" },
      productionGuides
    );
    expect(first.size).toBe("S");

    const second = recommendSize(
      { chest_cm: 120, waist_cm: 110, hips_cm: 130, height_cm: 180, fit: "regular" },
      productionGuides
    );
    expect(second.status).toBe("no_fit");
    expect(second.size).toBe("");
  });

  it("rejects empty, negative, zero, non-finite and implausible values", () => {
    for (const chest_cm of [0, -12, Number.NaN, Number.POSITIVE_INFINITY, 999]) {
      const result = recommendSize(
        { chest_cm, waist_cm: 70, hips_cm: 94, height_cm: 160, fit: "regular" },
        productionGuides
      );
      expect(result.status).toBe("no_fit");
    }
  });

  it("does not recommend when required measurements are missing", () => {
    const incomplete = [
      guide([
        measurement({
          size_label: "S",
          garment_chest_cm: 88,
          garment_waist_cm: 72,
          garment_hips_cm: null,
        }),
      ]),
    ];
    expect(
      recommendSize(
        { chest_cm: 86, waist_cm: 70, height_cm: 160, fit: "regular" },
        incomplete
      ).status
    ).toBe("no_fit");
  });

  it("reports insufficient guide data through hasUsableMeasurements", () => {
    expect(hasUsableMeasurements([guide([])])).toBe(false);
    expect(
      hasUsableMeasurements([
        guide([measurement({ size_label: "S", garment_chest_cm: -5 })]),
      ])
    ).toBe(false);
    expect(recommendSize({ chest_cm: 90, fit: "regular" }, [guide([])]).status).toBe("no_fit");
  });
});

describe("stock gate", () => {
  it("reports an out-of-stock compatible size without recommending an incompatible one", () => {
    const result = recommendSize(
      {
        chest_cm: 92,
        waist_cm: 76,
        hips_cm: 100,
        height_cm: 165,
        fit: "regular",
        available_sizes: ["S"],
      },
      productionGuides
    );
    expect(result.status).toBe("out_of_stock");
    expect(result.size).toBe("");
    expect(result.reason_ru).toContain("отсутствует в наличии");
  });

  it("uses an in-stock compatible size when several sizes fit", () => {
    const result = recommendSize(
      {
        chest_cm: 86,
        waist_cm: 70,
        hips_cm: 94,
        height_cm: 160,
        fit: "regular",
        available_sizes: ["M", "S"],
      },
      productionGuides
    );
    expect(result.size).toBe("S");
    expect(result.reason_ru).toContain("Размер есть в наличии");
  });
});

describe("fit, stretch and garment type", () => {
  const singleChest = (overrides: Partial<SizeGuide> = {}) => [
    guide(
      [
        measurement({
          size_label: "S",
          garment_chest_cm: 90,
        }),
      ],
      { garment_type: "top", ...overrides }
    ),
  ];

  it("handles fitted, regular and relaxed ease ranges separately", () => {
    expect(recommendSize({ chest_cm: 89, fit: "fitted" }, singleChest()).size).toBe("S");
    expect(recommendSize({ chest_cm: 89, fit: "regular" }, singleChest()).status).toBe("no_fit");
    expect(recommendSize({ chest_cm: 89, fit: "relaxed" }, singleChest()).status).toBe("no_fit");

    expect(recommendSize({ chest_cm: 88, fit: "regular" }, singleChest()).size).toBe("S");
    expect(recommendSize({ chest_cm: 84, fit: "relaxed" }, singleChest()).size).toBe("S");
    expect(recommendSize({ chest_cm: 84, fit: "fitted" }, singleChest()).status).toBe("no_fit");
  });

  it("never assumes stretch when the guide has no stretch value", () => {
    expect(recommendSize({ chest_cm: 92, fit: "regular" }, singleChest()).status).toBe("no_fit");
  });

  it("uses an explicitly stored stretch percentage", () => {
    const result = recommendSize(
      { chest_cm: 92, fit: "regular" },
      singleChest({ stretch_percent: 5 })
    );
    expect(result.size).toBe("S");
    expect(result.reason_ru).toContain("Эластичность ткани 5% учтена");
  });

  it("uses garment type to decide which measurements are required", () => {
    const bottoms = [
      guide(
        [
          measurement({
            size_label: "M",
            garment_waist_cm: 78,
            garment_hips_cm: 102,
          }),
        ],
        { garment_type: "bottoms" }
      ),
    ];
    expect(
      recommendSize(
        { chest_cm: 120, waist_cm: 76, hips_cm: 100, fit: "regular" },
        bottoms
      ).size
    ).toBe("M");

    const top = [
      guide(
        [
          measurement({
            size_label: "M",
            garment_waist_cm: 78,
            garment_hips_cm: 102,
          }),
        ],
        { garment_type: "top" }
      ),
    ];
    expect(
      recommendSize(
        { chest_cm: 120, waist_cm: 76, hips_cm: 100, fit: "regular" },
        top
      ).status
    ).toBe("no_fit");
  });

  it("treats one comparable field as approximate", () => {
    const result = recommendSize({ chest_cm: 88, fit: "regular" }, singleChest());
    expect(result.size).toBe("S");
    expect(result.status).toBe("approximate");
  });
});

describe("size guide lookup and ordering", () => {
  const guideRow = (overrides: Partial<SizeGuide> = {}): SizeGuide => ({
    id: "g2",
    product_id: null,
    category_id: "cat-1",
    name_ru: "Женская одежда",
    name_uz: "Ayollar kiyimi",
    garment_type: "dress",
    fit_notes_ru: "",
    fit_notes_uz: "",
    is_active: true,
    measurements: [],
    ...overrides,
  });

  it("matches a product guide or a category guide, not both at once", () => {
    expect(matchesSizeGuide(guideRow({ product_id: "p1" }), "p1", "cat-1")).toBe(true);
    expect(matchesSizeGuide(guideRow(), "p1", "cat-1")).toBe(true);
    expect(matchesSizeGuide(guideRow({ product_id: "p2", category_id: null }), "p1", "cat-1")).toBe(false);
    expect(matchesSizeGuide(guideRow({ is_active: false }), "p1", "cat-1")).toBe(false);
  });

  it("sorts sizes XS → S → M → L → XL → XXL", () => {
    expect(sortSizes(["XXL", "L", "XS", "M", "XL", "S"])).toEqual([
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL",
    ]);
  });

  it("sorts guide rows by size label", () => {
    const rows = [
      { size_label: "XXL", sort_order: 3 },
      { size_label: "XS", sort_order: 2 },
      { size_label: "M", sort_order: 1 },
      { size_label: "S", sort_order: 0 },
    ];
    expect(sortSizeRows(rows).map((r) => r.size_label)).toEqual(["XS", "S", "M", "XXL"]);
  });
});

/** The category grid of the black dress: regular + 5% stretch. */
const stretchCategoryGuides = productionGuides.map((g) => ({ ...g, stretch_percent: 5 }));

describe("stretch is a capability, not a mandatory expansion", () => {
  it("recommends M for the reported 165 / 92 / 76 / 100 scenario", () => {
    const result = recommendSize(
      { chest_cm: 92, waist_cm: 76, hips_cm: 100, height_cm: 165, fit: "regular" },
      stretchCategoryGuides
    );
    expect(result.status).toBe("recommended");
    expect(result.size).toBe("M");
    expect(result.reason_ru).toContain("запас 2 см");
    expect(result.reason_ru).toContain("Эластичность ткани 5% учтена");
    expect(result.reason_ru).toContain("обязательным растяжением не является");
  });

  it("recommends L for the reported 165 / 96 / 80 / 104 scenario", () => {
    const result = recommendSize(
      { chest_cm: 96, waist_cm: 80, hips_cm: 104, height_cm: 165, fit: "regular" },
      stretchCategoryGuides
    );
    expect(result.status).toBe("recommended");
    expect(result.size).toBe("L");
    expect(result.reason_ru).toContain("запас 4 см");
  });

  it.each([null, 0, 5, 10])("keeps a correct size for stretch=%s", (stretch) => {
    const result = recommendSize(
      { chest_cm: 92, waist_cm: 76, hips_cm: 100, height_cm: 165, fit: "regular" },
      productionGuides.map((g) => ({ ...g, stretch_percent: stretch }))
    );
    expect(result.size).toBe("M");
  });

  it("lets stretch rescue a slightly tight garment but never invents stretch", () => {
    const grid = [
      guide([measurement({ size_label: "S", garment_chest_cm: 90 })], {
        garment_type: "top",
      }),
    ];
    expect(recommendSize({ chest_cm: 92, fit: "regular" }, grid).status).toBe("no_fit");
    expect(
      recommendSize(
        { chest_cm: 92, fit: "regular" },
        grid.map((g) => ({ ...g, stretch_percent: 0 }))
      ).status
    ).toBe("no_fit");
    for (const stretch of [5, 10]) {
      const result = recommendSize(
        { chest_cm: 92, fit: "regular" },
        grid.map((g) => ({ ...g, stretch_percent: stretch }))
      );
      expect(result.size).toBe("S");
      // The honest unstretched gap is negative; the explanation states the
      // maximum stretched measurement instead of pretending the gap is 2 cm.
      expect(result.reason_ru).toContain("запас -2 см");
      expect(result.reason_ru).toContain(
        `до ${Math.round(90 * (1 + stretch / 100) * 10) / 10} см при растяжении ${stretch}%`
      );
    }
  });

  it("does not sell a physically unsuitable size just because fabric stretches", () => {
    const grid = [
      guide([measurement({ size_label: "S", garment_chest_cm: 90 })], {
        garment_type: "top",
        stretch_percent: 10,
      }),
    ];
    expect(recommendSize({ chest_cm: 100, fit: "regular" }, grid).status).toBe("no_fit");
    expect(
      recommendSize(
        { chest_cm: 120, waist_cm: 110, hips_cm: 130, height_cm: 180, fit: "regular" },
        stretchCategoryGuides
      ).status
    ).toBe("no_fit");
  });

  it.each(["fitted", "regular", "relaxed"] as const)(
    "handles fit=%s with the stretched category grid",
    (fit) => {
      const result = recommendSize(
        { chest_cm: 92, waist_cm: 76, hips_cm: 100, height_cm: 165, fit },
        stretchCategoryGuides
      );
      // 2 cm unstretched ease is enough for fitted/regular (M). With 5%
      // stretch the looser L (8 cm ease) is the closest relaxed fit.
      expect(result.status).toBe("recommended");
      expect(result.size).toBe(fit === "relaxed" ? "L" : "M");
    }
  );

  it("reports out-of-stock instead of an incompatible size with stretch enabled", () => {
    const result = recommendSize(
      {
        chest_cm: 92,
        waist_cm: 76,
        hips_cm: 100,
        height_cm: 165,
        fit: "regular",
        available_sizes: ["S"],
      },
      stretchCategoryGuides
    );
    expect(result.status).toBe("out_of_stock");
    expect(result.size).toBe("");
    expect(result.reason_ru).toContain("M есть, но отсутствует в наличии");
  });

  it("provides UZ explanation for the stretched category grid", () => {
    const result = recommendSize(
      { chest_cm: 92, waist_cm: 76, hips_cm: 100, height_cm: 165, fit: "regular" },
      stretchCategoryGuides
    );
    expect(result.reason_uz).toContain("zaxira 2 sm");
    expect(result.reason_uz).toContain("5% choʻzilish");
    expect(result.reason_uz).toContain("majburiy choʻzilish emas");
  });
});

describe("product guide priority", () => {
  const categoryGuide = guide([], {
    id: "cat-guide",
    product_id: null,
    category_id: "cat-1",
  });
  const productGuide = guide(
    [measurement({ size_label: "S", garment_chest_cm: 88 })],
    { id: "own-guide", product_id: "p1", category_id: null }
  );

  it("uses the product guide only when one exists", () => {
    expect(pickEffectiveGuides([categoryGuide, productGuide], "p1").map((g) => g.id)).toEqual([
      "own-guide",
    ]);
    expect(pickEffectiveGuides([categoryGuide], "p1").map((g) => g.id)).toEqual(["cat-guide"]);
  });

  it("ignores inactive guides and unrelated products", () => {
    const inactive = { ...productGuide, id: "inactive", is_active: false };
    expect(
      pickEffectiveGuides([categoryGuide, inactive], "p1").map((g) => g.id)
    ).toEqual(["cat-guide"]);
    expect(pickEffectiveGuides([productGuide], "p2")).toEqual([]);
  });
});
