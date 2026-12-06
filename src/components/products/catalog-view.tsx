"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { CatalogResult, Category, Gender } from "@/types";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { sortSizes } from "@/lib/sizing/sort";
import { cn } from "@/lib/utils";
import { ProductCard } from "@/components/products/product-card";
import { useFocusTrap } from "@/lib/a11y/use-focus-trap";

export interface CatalogState {
  gender?: Gender;
  category?: string;
  size?: string;
  color?: string;
  priceMin?: string;
  priceMax?: string;
  inStock?: boolean;
  search?: string;
  sort?: string;
  page?: number;
}

const ALL_SIZES = sortSizes(["XS", "S", "M", "L", "XL", "XXL"]);

export function CatalogView({
  locale,
  dict,
  result,
  categories,
  colors,
  state,
  lockGender,
}: {
  locale: Locale;
  dict: Dictionary;
  result: CatalogResult;
  categories: Category[];
  colors: { name: string; hex: string }[];
  state: CatalogState;
  lockGender?: Gender;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef<HTMLDivElement>(null);
  useFocusTrap(filtersOpen, filtersRef, () => setFiltersOpen(false));
  const [priceMin, setPriceMin] = useState(state.priceMin ?? "");
  const [priceMax, setPriceMax] = useState(state.priceMax ?? "");
  const [search, setSearch] = useState(state.search ?? "");

  const push = useCallback(
    (patch: Record<string, string | undefined>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === "") params.delete(key);
        else params.set(key, value);
      }
      params.delete("page");
      startTransition(() => {
        router.push(`${pathname}?${params.toString()}`, { scroll: false });
      });
    },
    [router, pathname, searchParams]
  );

  const setPage = (page: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (page <= 1) params.delete("page");
    else params.set("page", String(page));
    startTransition(() => router.push(`${pathname}?${params.toString()}`));
  };

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (state.category) n++;
    if (state.size) n++;
    if (state.color) n++;
    if (state.priceMin || state.priceMax) n++;
    if (state.inStock) n++;
    if (!lockGender && state.gender) n++;
    return n;
  }, [state, lockGender]);

  const clearAll = () => {
    setPriceMin("");
    setPriceMax("");
    startTransition(() => router.push(pathname, { scroll: false }));
  };

  const filterPanel = (
    <div className="space-y-9">
      {/* Gender (only in general catalog) */}
      {!lockGender && (
        <fieldset className="border-b border-line pb-8">
          <legend className="field-label mb-4">{dict.catalog.gender}</legend>
          <div className="flex flex-wrap gap-2">
            {[
              { value: undefined, label: dict.catalog.all },
              { value: "women", label: dict.nav.women },
              { value: "men", label: dict.nav.men },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => push({ gender: opt.value, category: undefined })}
                className={cn(
                  "h-10 border px-4 text-[10px] font-semibold uppercase tracking-wideish transition-all duration-300 ease-silk",
                  state.gender === opt.value
                    ? "border-chocolate bg-chocolate text-cream"
                    : "border-line bg-cream text-chocolate hover:border-bronze hover:text-espresso"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {/* Category */}
      <fieldset className="border-b border-line pb-8">
        <legend className="field-label mb-4">{dict.catalog.category}</legend>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => push({ category: undefined })}
            className={cn(
              "h-10 border px-3.5 text-[11px] tracking-wide transition-all duration-300 ease-silk",
              !state.category
                ? "border-chocolate bg-chocolate text-cream"
                : "border-line bg-cream text-chocolate hover:border-bronze hover:text-espresso"
            )}
          >
            {dict.catalog.allCategories}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => push({ category: state.category === c.slug ? undefined : c.slug })}
              className={cn(
                "h-10 border px-3.5 text-[11px] tracking-wide transition-all duration-300 ease-silk",
                state.category === c.slug
                  ? "border-chocolate bg-chocolate text-cream"
                  : "border-line bg-cream text-chocolate hover:border-bronze hover:text-espresso"
              )}
            >
              {locale === "uz" ? c.name_uz : c.name_ru}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Size */}
      <fieldset className="border-b border-line pb-8">
        <legend className="field-label mb-4">{dict.catalog.size}</legend>
        <div className="flex flex-wrap gap-2">
          {ALL_SIZES.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => push({ size: state.size === size ? undefined : size })}
              className={cn(
                "h-11 w-11 border text-[11px] font-medium transition-all duration-300 ease-silk",
                state.size === size
                  ? "border-chocolate bg-chocolate text-cream"
                  : "border-line bg-cream text-chocolate hover:border-bronze hover:text-espresso"
              )}
            >
              {size}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Color */}
      {colors.length > 0 && (
        <fieldset className="border-b border-line pb-8">
          <legend className="field-label mb-4">{dict.catalog.color}</legend>
          <div className="flex flex-wrap gap-3">
            {colors.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                aria-label={`${dict.catalog.color}: ${c.name}`}
                aria-pressed={state.color === c.hex}
                onClick={() => push({ color: state.color === c.hex ? undefined : c.hex })}
                className={cn(
                  "h-8 w-8 rounded-full border border-chocolate/15 transition-all duration-300 ease-silk",
                  state.color === c.hex
                    ? "scale-105 ring-1 ring-chocolate ring-offset-2 ring-offset-cream"
                    : "hover:scale-105 hover:ring-1 hover:ring-bronze"
                )}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </fieldset>
      )}

      {/* Price */}
      <fieldset className="border-b border-line pb-8">
        <legend className="field-label mb-4">{dict.catalog.price}, {dict.common.currency}</legend>
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={priceMin}
            onChange={(e) => setPriceMin(e.target.value)}
            placeholder={dict.catalog.priceFrom}
            aria-label={`${dict.catalog.price} ${dict.catalog.priceFrom}`}
            className="field h-11 px-3 py-0 text-[12px]"
          />
          <span className="text-chocolate">—</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={priceMax}
            onChange={(e) => setPriceMax(e.target.value)}
            placeholder={dict.catalog.priceTo}
            aria-label={`${dict.catalog.price} ${dict.catalog.priceTo}`}
            className="field h-11 px-3 py-0 text-[12px]"
          />
          <button
            type="button"
            onClick={() => push({ priceMin: priceMin || undefined, priceMax: priceMax || undefined })}
            className="btn-outline btn-sm h-11 shrink-0 px-4"
          >
            OK
          </button>
        </div>
      </fieldset>

      {/* Availability */}
      <label className="flex cursor-pointer items-center gap-3 text-[12px] text-chocolate transition-colors hover:text-espresso">
        <input
          type="checkbox"
          checked={state.inStock ?? false}
          onChange={(e) => push({ inStock: e.target.checked ? "1" : undefined })}
          className="h-4 w-4 accent-bronze"
        />
        {dict.catalog.inStockOnly}
      </label>

      {activeFilterCount > 0 && (
        <button type="button" onClick={clearAll} className="btn-ghost btn-sm px-0 text-chocolate hover:text-espresso">
          <X className="h-4 w-4" aria-hidden />
          {dict.catalog.clear}
        </button>
      )}
    </div>
  );

  return (
    <div className="container-site mt-6 md:mt-8">
      {/* Editorial index */}
      <div className="flex flex-col gap-8 border-b border-line pb-10 md:flex-row md:items-end md:justify-between md:pb-14">
        <div>
          <p className="section-kicker">{dict.catalog.title}</p>
          <p className="editorial-title mt-5 text-[clamp(3rem,8vw,6.5rem)] uppercase text-chocolate">
            {lockGender
              ? lockGender === "men"
                ? dict.nav.men
                : dict.nav.women
              : state.gender === "men"
                ? dict.nav.men
                : state.gender === "women"
                  ? dict.nav.women
                  : dict.catalog.all}
          </p>
        </div>
        <div className="flex items-end gap-4 bg-pistachio/40 px-5 py-4 md:gap-5 md:px-7 md:py-5">
          <span className="editorial-title text-[clamp(3.5rem,6vw,5.5rem)] leading-none tabular-nums text-chocolate">
            {String(result.total).padStart(2, "0")}
          </span>
          <span className="mb-2 text-[10px] font-semibold uppercase tracking-luxe text-chocolate">
            {dict.common.pcs}
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="sticky top-16 z-30 -mx-4 border-b border-line bg-cream/95 px-4 py-4 backdrop-blur-md sm:-mx-8 sm:px-8 md:top-20 lg:-mx-12 lg:px-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="btn-outline btn-sm h-10 gap-2 px-4"
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              {dict.catalog.showFilters}
              {activeFilterCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center bg-chocolate px-1 text-[10px] font-semibold text-cream">
                  {activeFilterCount}
                </span>
              )}
            </button>
            <p className="text-[11px] font-medium uppercase tracking-wideish text-chocolate" aria-live="polite">
              {dict.catalog.results.replace("{n}", String(result.total))}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                push({ search: search.trim() || undefined });
              }}
              className="hidden sm:block"
            >
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.catalog.searchPlaceholder}
                aria-label={dict.catalog.searchPlaceholder}
                className="field h-10 w-56 py-0 text-[12px]"
              />
            </form>
            <select
              value={state.sort ?? "newest"}
              onChange={(e) => push({ sort: e.target.value === "newest" ? undefined : e.target.value })}
              aria-label={dict.catalog.sort}
              className="field h-10 w-auto cursor-pointer py-0 text-[12px]"
            >
              <option value="newest">{dict.catalog.sortNewest}</option>
              <option value="price_asc">{dict.catalog.sortPriceAsc}</option>
              <option value="price_desc">{dict.catalog.sortPriceDesc}</option>
            </select>
          </div>
        </div>
      </div>

      <div className="mt-9 flex gap-10 md:mt-12 lg:gap-16">
        {/* Desktop filters */}
        <aside
          className="no-scrollbar hidden w-60 shrink-0 self-start lg:sticky lg:top-32 lg:block lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto lg:pr-2"
          aria-label={dict.catalog.filters}
        >
          {filterPanel}
        </aside>

        {/* Grid */}
        <div className={cn("min-w-0 flex-1 transition-opacity duration-500 ease-silk", isPending && "opacity-60")}>
          {result.products.length === 0 ? (
            <div className="flex flex-col items-center border-y border-line py-20 text-center md:py-28">
              <p className="editorial-title text-3xl text-chocolate md:text-5xl">{dict.catalog.empty}</p>
              <p className="mt-4 max-w-sm text-[13px] leading-relaxed text-chocolate">{dict.catalog.emptyHint}</p>
              <button type="button" onClick={clearAll} className="btn-outline btn-md mt-8">
                {dict.catalog.clear}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-6 gap-y-14 md:grid-cols-3 md:gap-x-8 xl:grid-cols-4">
                {result.products.map((p) => (
                  <ProductCard key={p.id} product={p} locale={locale} dict={dict} />
                ))}
              </div>

              {result.totalPages > 1 && (
                <nav className="mt-16 flex items-center justify-center gap-2 border-t border-line pt-10" aria-label="Pagination">
                  {Array.from({ length: result.totalPages }, (_, i) => i + 1).map((page) => (
                    <button
                      key={page}
                      type="button"
                      onClick={() => setPage(page)}
                      aria-current={page === result.page ? "page" : undefined}
                      className={cn(
                        "h-10 w-10 border border-line text-[12px] transition-all duration-300 ease-silk",
                        page === result.page
                          ? "border-chocolate bg-chocolate text-cream"
                          : "text-chocolate hover:border-bronze hover:text-espresso"
                      )}
                    >
                      {page}
                    </button>
                  ))}
                </nav>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile filter drawer */}
      {filtersOpen && (
        <div ref={filtersRef} tabIndex={-1} className="fixed inset-0 z-50 outline-none lg:hidden" role="dialog" aria-modal="true" aria-label={dict.catalog.filters}>
          <style>{`
            @keyframes catalog-drawer-veil { from { opacity: 0; } to { opacity: 1; } }
            @keyframes catalog-drawer-in { from { transform: translateX(24px); opacity: 0.5; } to { transform: translateX(0); opacity: 1; } }
          `}</style>
          <button
            type="button"
            className="absolute inset-0 bg-espresso/45 backdrop-blur-[2px]"
            style={{ animation: "catalog-drawer-veil 400ms ease both" }}
            onClick={() => setFiltersOpen(false)}
            aria-label={dict.common.close}
          />
          <div
            className="absolute inset-y-0 right-0 flex w-[90%] max-w-md flex-col border-l border-line bg-cream"
            style={{ animation: "catalog-drawer-in 500ms cubic-bezier(0.22,1,0.36,1) both" }}
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <p className="eyebrow">{dict.catalog.filters}</p>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="flex h-10 w-10 items-center justify-center border border-line text-chocolate transition-colors hover:border-bronze hover:text-chocolate"
                aria-label={dict.common.close}
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-7">{filterPanel}</div>
            <div className="border-t border-line p-4">
              <button type="button" onClick={() => setFiltersOpen(false)} className="btn-primary btn-md w-full">
                {dict.catalog.apply} · {result.total}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
