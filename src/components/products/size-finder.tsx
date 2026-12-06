"use client";

import { useMemo, useState } from "react";
import { Ruler } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import type { FitPreference, SizeGuide, SizeRecommendationInput } from "@/types";
import { hasUsableMeasurements, recommendSize } from "@/lib/sizing/recommend";
import { sortSizeRows } from "@/lib/sizing/sort";

const FITS: FitPreference[] = ["relaxed", "regular", "fitted"];

const summaryClass =
  "flex cursor-pointer list-none items-center justify-between text-[11px] font-semibold uppercase tracking-luxe text-chocolate transition-colors duration-300 hover:text-espresso";

export function SizeFinder({
  guides,
  locale,
  dict,
  availableSizes,
  defaultFit = "regular",
  onPick,
}: {
  guides: SizeGuide[];
  locale: Locale;
  dict: Dictionary;
  /** Sizes currently in stock for the selected colour. */
  availableSizes?: string[];
  /** Fit inferred from the category/garment, overridable by the customer. */
  defaultFit?: FitPreference;
  onPick: (size: string) => void;
}) {
  const [height, setHeight] = useState("");
  const [chest, setChest] = useState("");
  const [waist, setWaist] = useState("");
  const [hips, setHips] = useState("");
  const [fit, setFit] = useState<FitPreference>(defaultFit);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const usable = useMemo(() => hasUsableMeasurements(guides), [guides]);
  const rows = useMemo(
    () => sortSizeRows(guides.flatMap((g) => g.measurements ?? [])),
    [guides]
  );

  const recommendation = useMemo(() => {
    if (!usable || !submitted) return null;
    const input: SizeRecommendationInput = {
      height_cm: height ? Number(height) : undefined,
      chest_cm: chest ? Number(chest) : undefined,
      waist_cm: waist ? Number(waist) : undefined,
      hips_cm: hips ? Number(hips) : undefined,
      fit,
      available_sizes: availableSizes,
    };
    return recommendSize(input, guides);
  }, [guides, usable, submitted, height, chest, waist, hips, fit, availableSizes]);

  function handleSubmit() {
    const values = [
      { value: height, min: 120, max: 230 },
      { value: chest, min: 40, max: 250 },
      { value: waist, min: 40, max: 250 },
      { value: hips, min: 40, max: 250 },
    ];
    const entered = values.filter((item) => item.value.trim() !== "");
    if (!entered.length) {
      setError(dict.product.sizeEmptyFields);
      setSubmitted(false);
      return;
    }
    const invalid = entered.some(({ value, min, max }) => {
      const parsed = Number(value);
      return !Number.isFinite(parsed) || parsed < min || parsed > max;
    });
    if (invalid) {
      setError(dict.product.sizeInvalidFields);
      setSubmitted(false);
      return;
    }
    setError(null);
    setSubmitted(true);
  }

  function updateFit(next: FitPreference) {
    setFit(next);
    setError(null);
    setSubmitted(false);
  }

  const fitLabels: Record<FitPreference, string> = {
    relaxed: dict.product.fitRelaxed,
    regular: dict.product.fitRegular,
    fitted: dict.product.fitFitted,
  };

  return (
    <div className="space-y-3 border-b border-line py-6">
      <details className="group">
        <summary className={summaryClass}>
          <span className="inline-flex items-center gap-2">
            <Ruler className="h-3.5 w-3.5 text-bronze" aria-hidden />
            {dict.product.findSize}
          </span>
          <span className="text-lg font-light leading-none text-bronze transition-transform duration-500 ease-silk group-open:rotate-45">
            +
          </span>
        </summary>

        <div className="mt-5 space-y-5">
          {!usable && (
            <p className="border-l-2 border-bronze bg-pistachio/40 px-4 py-3 text-[12px] leading-relaxed text-chocolate">
              <strong className="font-semibold text-espresso">{dict.product.sizeInsufficient}.</strong>{" "}
              {dict.product.sizeInsufficientNote}
            </p>
          )}

          {usable && (
            <form
              className="grid grid-cols-2 gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit();
              }}
            >
              {(
                [
                  ["height", dict.product.height, height, setHeight, 120, 230],
                  ["chest", dict.product.chest, chest, setChest, 40, 250],
                  ["waist", dict.product.waist, waist, setWaist, 40, 250],
                  ["hips", dict.product.hips, hips, setHips, 40, 250],
                ] as const
              ).map(([key, label, value, setValue, min, max]) => (
                <label key={key} className="block">
                  <span className="mb-1.5 block text-[10px] uppercase tracking-wideish text-chocolate">{label}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={min}
                    max={max}
                    value={value}
                    onChange={(e) => {
                      setValue(e.target.value);
                      setError(null);
                      setSubmitted(false);
                    }}
                    className="h-11 w-full border border-line bg-cream px-3 text-[13px] text-espresso outline-none transition-colors duration-300 focus:border-bronze"
                  />
                </label>
              ))}
              <label className="col-span-2 block">
                <span className="mb-1.5 block text-[10px] uppercase tracking-wideish text-chocolate">{dict.product.fit}</span>
                <select
                  value={fit}
                  onChange={(e) => updateFit(e.target.value as FitPreference)}
                  className="h-11 w-full border border-line bg-cream px-3 text-[13px] text-espresso outline-none transition-colors duration-300 focus:border-bronze"
                >
                  {FITS.map((f) => (
                    <option key={f} value={f}>
                      {fitLabels[f]}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="btn-outline btn-md col-span-2 w-full">
                {dict.product.findSizeButton}
              </button>
            </form>
          )}

          {error && <p className="text-[12px] text-chocolate">{error}</p>}

          {usable && submitted && !recommendation && (
            <p className="border-l-2 border-bronze bg-pistachio/40 px-4 py-3 text-[12px] leading-relaxed text-chocolate">
              <strong className="font-semibold text-espresso">{dict.product.sizeInsufficient}.</strong>{" "}
              {dict.product.sizeInsufficientNote}
            </p>
          )}

          {recommendation &&
            (recommendation.status === "no_fit" || recommendation.status === "out_of_stock") && (
              <p className="border-l-2 border-bronze bg-pistachio/40 px-4 py-3 text-[12px] leading-relaxed text-chocolate">
                {locale === "uz" ? recommendation.reason_uz : recommendation.reason_ru}
              </p>
            )}

          {recommendation &&
            (recommendation.status === "recommended" || recommendation.status === "approximate") && (
              <div className="border border-line bg-pistachio/30 p-4">
                <p className="eyebrow">
                  {recommendation.confidence === "recommended"
                    ? dict.product.sizeRecommended
                    : dict.product.sizeApproximate}
                </p>
                <p className="mt-2 font-display text-3xl text-chocolate">{recommendation.size}</p>
                <p className="mt-2 text-[12px] leading-relaxed text-chocolate">
                  {locale === "uz" ? recommendation.reason_uz : recommendation.reason_ru}
                </p>
                <button type="button" className="line-link mt-4 text-[11px]" onClick={() => onPick(recommendation.size)}>
                  {dict.product.sizeUse} →
                </button>
              </div>
            )}

          <p className="text-[11px] leading-relaxed text-chocolate">{dict.product.finderHint}</p>
        </div>
      </details>

      <details className="group border-t border-line/80 pt-3">
        <summary className={summaryClass}>
          <span>{dict.product.sizeGuide}</span>
          <span className="text-lg font-light leading-none text-bronze transition-transform duration-500 ease-silk group-open:rotate-45">
            +
          </span>
        </summary>
        <div className="mt-5">
          {rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left text-[11px] text-chocolate">
                <thead>
                  <tr className="border-b border-line text-[10px] uppercase tracking-wideish">
                    <th className="py-2 pr-3 font-semibold">{dict.product.size}</th>
                    <th className="py-2 pr-3 font-semibold">{dict.product.chestShort}</th>
                    <th className="py-2 pr-3 font-semibold">{dict.product.waistShort}</th>
                    <th className="py-2 pr-3 font-semibold">{dict.product.hipsShort}</th>
                    <th className="py-2 font-semibold">{dict.product.heightShort}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-medium text-espresso">{r.size_label}</td>
                      <td className="py-2 pr-3 tabular-nums">{r.garment_chest_cm ?? "—"}</td>
                      <td className="py-2 pr-3 tabular-nums">{r.garment_waist_cm ?? "—"}</td>
                      <td className="py-2 pr-3 tabular-nums">{r.garment_hips_cm ?? "—"}</td>
                      <td className="py-2 tabular-nums">
                        {r.height_min_cm != null && r.height_max_cm != null
                          ? `${r.height_min_cm}–${r.height_max_cm}`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="border-l-2 border-bronze bg-pistachio/40 px-4 py-3 text-[12px] leading-relaxed text-chocolate">
              <strong className="font-semibold text-espresso">{dict.product.sizeInsufficient}.</strong>{" "}
              {dict.product.sizeInsufficientNote}
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
