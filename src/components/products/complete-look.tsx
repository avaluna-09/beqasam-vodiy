"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { effectivePrice, type Product } from "@/types";
import { cn, formatPrice } from "@/lib/utils";
import {
  cartItemFromVariant,
  lookBundleTotal,
  lookProductAvailable,
  lookVariantOptions,
} from "@/lib/looks/cart";
import { useCart } from "@/components/cart/cart-context";
import { ProductCard } from "@/components/products/product-card";
import { Reveal } from "@/components/ui/reveal";
import { Modal } from "@/components/ui/modal";

/**
 * Shared rendering for manual (admin-authored) and automatic looks. The
 * shopper chooses a real variant for every item; nothing is auto-selected and
 * sold-out variants stay disabled. Existing cart items are never removed.
 */
export function CompleteLook({
  products,
  locale,
  dict,
  heading,
  title,
  description,
}: {
  products: Product[];
  locale: Locale;
  dict: Dictionary;
  heading: string;
  title?: string;
  description?: string;
}) {
  const { addItem, items } = useCart();
  const cartQuantities = useMemo(
    () => new Map(items.map((item) => [item.variantId, item.quantity])),
    [items]
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selection, setSelection] = useState<Record<string, string>>({});
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [addedCount, setAddedCount] = useState<number | null>(null);
  // Guard stays latched until the shopper opens the picker again: a rapid
  // double-click must never add the same variants twice.
  const submitted = useRef(false);

  const options = useMemo(
    () =>
      new Map(
        products.map((product) => [product.id, lookVariantOptions(product, cartQuantities)])
      ),
    [products, cartQuantities]
  );
  const included = products.filter((product) => !excluded.has(product.id));
  const addableCount = included.filter((product) =>
    lookProductAvailable(product, cartQuantities)
  ).length;
  const total = lookBundleTotal(products, excluded);
  const selectedCount = included.filter((product) => Boolean(selection[product.id])).length;
  const ready =
    included.length > 0 &&
    included.every((product) =>
      options
        .get(product.id)
        ?.some((option) => option.key === selection[product.id] && option.available)
    );

  function openPicker() {
    submitted.current = false;
    setSelection({});
    setExcluded(new Set());
    setAddedCount(null);
    setPickerOpen(true);
  }

  function toggleExclude(productId: string) {
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
    setSelection((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  }

  function addSelected() {
    if (submitted.current || !ready) return;
    submitted.current = true;
    let count = 0;
    for (const product of included) {
      const option = options
        .get(product.id)
        ?.find((item) => item.key === selection[product.id] && item.available);
      if (!option) continue;
      addItem(cartItemFromVariant(product, option.variant, locale));
      count += 1;
    }
    setPickerOpen(false);
    setSelection({});
    setExcluded(new Set());
    setAddedCount(count);
    window.setTimeout(() => setAddedCount(null), 3000);
  }

  const nameOf = (product: Product) =>
    locale === "uz" ? product.name_uz : product.name_ru;

  return (
    <section className="mt-24 border-t border-line pt-12 md:mt-32">
      <Reveal>
        <p className="section-kicker">{dict.look.title}</p>
        <h2 className="editorial-title mt-4 text-3xl uppercase text-chocolate md:text-5xl">{heading}</h2>
        {title && <p className="mt-4 font-display text-xl font-light text-chocolate">{title}</p>}
        <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">{dict.look.subtitle}</p>
        {description && (
          <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-chocolate">{description}</p>
        )}
      </Reveal>

      {products.length === 0 ? (
        <p className="mt-10 border border-line bg-pistachio/25 px-5 py-8 text-center text-[13px] leading-relaxed text-chocolate">
          {dict.look.noItems}
        </p>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="button" onClick={openPicker} className="btn-primary btn-md btn-wrap">
              <Plus className="h-3.5 w-3.5" aria-hidden strokeWidth={1.4} />
              {dict.look.addAll}
            </button>
            <p className="text-[12px] text-chocolate">
              <span className="text-muted-dark">{dict.look.bundleTotal}: </span>
              <span className="font-display text-base tabular-nums">{formatPrice(total, locale)}</span>
              <span className="text-muted-dark"> · {dict.look.withoutDelivery}</span>
            </p>
            {addedCount !== null && (
              <p className="flex items-center gap-2 text-[12px] text-chocolate" role="status">
                <Check className="h-3.5 w-3.5 text-bronze" aria-hidden strokeWidth={1.4} />
                {dict.look.addedCount.replace("{n}", String(addedCount))}
              </p>
            )}
          </div>

          <div className="mt-10 grid grid-cols-2 gap-x-5 gap-y-12 md:grid-cols-4">
            {products.map((product, index) => (
              <Reveal key={product.id} delay={index * 70}>
                <ProductCard product={product} locale={locale} dict={dict} />
              </Reveal>
            ))}
          </div>
        </>
      )}

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={dict.look.chooseVariants}
        closeLabel={dict.common.close}
        wide
      >
        <div className="max-h-[65vh] space-y-5 overflow-y-auto pr-1">
          {products.map((product) => {
            const variants = options.get(product.id) ?? [];
            const available = lookProductAvailable(product, cartQuantities);
            const isExcluded = excluded.has(product.id);
            const image = [...(product.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];

            return (
              <div key={product.id} className="border-b border-line pb-5 last:border-b-0 last:pb-0">
                <div className="flex gap-4">
                  <div className="img-frame relative h-24 w-20 shrink-0 bg-pistachio/30">
                    {image ? (
                      <Image
                        src={image.url}
                        alt={locale === "uz" ? image.alt_uz : image.alt_ru}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="skeleton h-full w-full" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/${locale}/product/${product.slug}`}
                      className="font-display text-[15px] leading-snug text-chocolate transition-colors hover:text-bronze"
                    >
                      {nameOf(product)}
                    </Link>
                    <p className="mt-1 font-display text-[13px] tabular-nums text-espresso">
                      {formatPrice(effectivePrice(product), locale)}
                    </p>
                    {!available && (
                      <p className="mt-2 text-[11px] uppercase tracking-luxe text-chocolate">
                        {dict.look.unavailable}
                      </p>
                    )}
                    {isExcluded && (
                      <p className="mt-1 text-[11px] text-muted-dark">{dict.look.excluded}</p>
                    )}
                  </div>
                </div>

                {!isExcluded && available && (
                  <div
                    className="mt-4 flex flex-wrap gap-2"
                    role="group"
                    aria-label={`${dict.look.size} / ${dict.look.color}: ${nameOf(product)}`}
                  >
                    {variants.map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        disabled={!option.available}
                        aria-pressed={selection[product.id] === option.key}
                        onClick={() =>
                          setSelection((current) => ({ ...current, [product.id]: option.key }))
                        }
                        className={cn(
                          "flex items-center gap-2 border px-2.5 py-2 text-[11px] transition-colors duration-300",
                          !option.available &&
                            "cursor-not-allowed border-line text-muted-dark line-through opacity-50",
                          option.available &&
                            selection[product.id] === option.key &&
                            "border-bronze bg-pistachio/40 text-chocolate",
                          option.available &&
                            selection[product.id] !== option.key &&
                            "border-line text-chocolate hover:border-chocolate"
                        )}
                      >
                        <span
                          className="inline-block h-3 w-3 shrink-0 rounded-full border border-bronze/40"
                          style={{ backgroundColor: option.colorHex }}
                          aria-hidden
                        />
                        <span>
                          {dict.look.size} {option.size} · {option.color}
                        </span>
                        {option.available && (
                          <span className="text-[9px] text-muted-dark">
                            {dict.look.stock.replace("{n}", String(option.remaining))}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => toggleExclude(product.id)}
                  className="line-link mt-3 text-[11px]"
                >
                  {isExcluded ? dict.look.include : dict.look.exclude}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-6 border-t border-line pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="eyebrow">{dict.look.bundleTotal}</span>
            <span className="font-display text-xl tabular-nums text-espresso">
              {formatPrice(total, locale)}
              <span className="ml-2 text-[10px] text-muted-dark">{dict.look.withoutDelivery}</span>
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted-dark">
            {addableCount === 0
              ? dict.look.allUnavailable
              : dict.look.selected
                  .replace("{n}", String(selectedCount))
                  .replace("{m}", String(included.length))}
          </p>
          {!ready && addableCount > 0 && (
            <p className="mt-2 text-[11px] text-chocolate" role="status">
              {dict.look.needSelection}
            </p>
          )}
          <button
            type="button"
            onClick={addSelected}
            disabled={!ready}
            className="btn-primary btn-md mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50"
          >
            {dict.look.addSelected.replace("{n}", String(addableCount))}
          </button>
        </div>
      </Modal>
    </section>
  );
}
