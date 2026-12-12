"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Eye, Heart, Plus, X } from "lucide-react";
import type { Product, ProductVariant } from "@/types";
import { effectivePrice } from "@/types";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { quickVariantChoice, remainingStock, variantChoices } from "@/lib/cart/stock";
import { useCart } from "@/components/cart/cart-context";
import { useCustomerLists } from "@/components/customer/customer-lists-context";
import { Modal } from "@/components/ui/modal";
import { Price } from "./price";

const NEW_WINDOW_DAYS = 14;

export function ProductCard({
  product,
  locale,
  dict,
  priority,
}: {
  product: Product;
  locale: Locale;
  dict: Dictionary;
  priority?: boolean;
}) {
  const { addItem, items } = useCart();
  const { favoriteIds, toggleFavorite } = useCustomerLists();
  const [picking, setPicking] = useState(false);
  const [added, setAdded] = useState(false);
  const [quickView, setQuickView] = useState(false);
  const [quickSize, setQuickSize] = useState<string | null>(null);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);

  const name = locale === "uz" ? product.name_uz : product.name_ru;
  const favorite = favoriteIds.has(product.id);
  const image = product.images?.[0];
  // The card intentionally shows only the primary photo. Additional photos are
  // available in the product gallery, where the customer selects them manually.
  const href = `/${locale}/product/${product.slug}`;
  const price = effectivePrice(product);

  const cartByVariant = useMemo(
    () => new Map(items.map((item) => [item.variantId, item.quantity])),
    [items]
  );

  const availableSizes = useMemo(() => {
    const sizes = new Map<string, number>();
    for (const variant of product.variants ?? []) {
      const remaining = remainingStock(
        variant.stock_quantity,
        cartByVariant.get(variant.id) ?? 0
      );
      sizes.set(variant.size, Math.max(sizes.get(variant.size) ?? 0, remaining));
    }
    return [...sizes.entries()].map(
      ([size, remaining]) => [size, remaining > 0] as [string, boolean]
    );
  }, [product.variants, cartByVariant]);

  const isNew =
    Date.now() - new Date(product.created_at).getTime() < NEW_WINDOW_DAYS * 86400000;
  const hasSale =
    product.sale_price_uzs != null &&
    product.sale_price_uzs > 0 &&
    product.sale_price_uzs < product.base_price_uzs;
  const outOfStock = (product.variants ?? []).every((variant) => variant.stock_quantity <= 0);

  /**
   * Never silently switch the shopper to another colour (or size): when a size
   * has several colours, require an explicit choice of the exact variant.
   */
  function selectQuickSize(size: string) {
    const choice = quickVariantChoice(product.variants ?? [], size, cartByVariant);
    if (choice.kind === "unavailable") {
      setQuickSize(null);
      setLimitMessage(dict.product.cartLimitReached);
      return;
    }
    setLimitMessage(null);
    if (choice.kind === "add") {
      addQuickVariant(choice.variant);
      return;
    }
    setQuickSize(size);
    if (choice.options.every((option) => option.remaining < 1)) {
      setLimitMessage(dict.product.cartLimitReached);
    }
  }

  function addQuickVariant(variant: ProductVariant) {
    // Re-check at click time so a exhausted variant is never substituted.
    if (remainingStock(variant.stock_quantity, cartByVariant.get(variant.id) ?? 0) < 1) {
      setLimitMessage(dict.product.cartLimitReached);
      return;
    }
    addItem({
      productId: product.id,
      variantId: variant.id,
      sku: variant.sku,
      slug: product.slug,
      name,
      image: image?.url ?? "",
      size: variant.size,
      color: variant.color_name,
      colorHex: variant.color_hex,
      unitPrice: price,
      stock: variant.stock_quantity,
      quantity: 1,
    });
    setQuickSize(null);
    setLimitMessage(null);
    setPicking(false);
    setQuickView(false);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2200);
  }

  function openPicker() {
    setQuickSize(null);
    setLimitMessage(null);
    setPicking(true);
  }

  function openQuickView() {
    setQuickSize(null);
    setLimitMessage(null);
    setQuickView(true);
  }

  const sizeButtons = (
    <div>
      <div className="flex flex-wrap gap-2">
        {availableSizes.map(([size, inStock]) => {
          const remaining = (product.variants ?? [])
            .filter((variant) => variant.size === size)
            .reduce(
              (max, variant) =>
                Math.max(
                  max,
                  remainingStock(variant.stock_quantity, cartByVariant.get(variant.id) ?? 0)
                ),
              0
            );
          return (
            <button
              key={size}
              type="button"
              disabled={!inStock}
              onClick={() => selectQuickSize(size)}
              title={
                inStock
                  ? dict.cart.available.replace("{n}", String(remaining))
                  : dict.product.unavailable
              }
              className={cn(
                "flex h-10 min-w-10 items-center justify-center border px-2 text-[12px] font-medium transition-colors duration-300",
                inStock
                  ? "border-chocolate/25 text-chocolate hover:border-chocolate hover:bg-chocolate hover:text-cream"
                  : "cursor-not-allowed border-line text-muted-dark line-through opacity-50"
              )}
              aria-label={`${dict.product.size} ${size}`}
            >
              {size}
            </button>
          );
        })}
      </div>
      {quickSize && (
        <div className="mt-3">
          <p className="field-label">{dict.product.selectColor}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {variantChoices(product.variants ?? [], quickSize, cartByVariant).map(
              ({ variant, remaining }) => {
                return (
                  <button
                    key={variant.id}
                    type="button"
                    disabled={remaining < 1}
                    onClick={() => addQuickVariant(variant)}
                    title={
                      remaining > 0
                        ? dict.cart.available.replace("{n}", String(remaining))
                        : dict.product.unavailable
                    }
                    className={cn(
                      "flex items-center gap-2 border px-2 py-1.5 text-[10px] transition-colors duration-300",
                      remaining > 0
                        ? "border-chocolate/25 text-chocolate hover:border-chocolate hover:bg-chocolate hover:text-cream"
                        : "cursor-not-allowed border-line text-muted-dark line-through opacity-50"
                    )}
                    aria-label={`${dict.product.color} ${variant.color_name}, ${dict.product.size} ${variant.size}`}
                  >
                    <span
                      className="inline-block h-3 w-3 shrink-0 rounded-full border border-bronze/40"
                      style={{ backgroundColor: variant.color_hex }}
                      aria-hidden
                    />
                    {variant.color_name}
                  </button>
                );
              })}
          </div>
        </div>
      )}
      {limitMessage && (
        <p className="mt-2 text-[10px] leading-snug text-chocolate" role="status">
          {limitMessage}
        </p>
      )}
    </div>
  );

  return (
    <article className="group relative">
      <div className="img-frame aspect-[3/4] bg-pistachio/30">
        <Link href={href} aria-label={name} className="absolute inset-0 z-0 block">
          {image ? (
            <Image
              src={image.url}
              alt={locale === "uz" ? image.alt_uz : image.alt_ru}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
              priority={priority}
              className="product-image"
            />
          ) : (
            <div className="skeleton h-full w-full" />
          )}
        </Link>

        <div className="absolute left-3 top-3 z-10 flex flex-col items-start gap-1.5">
          {product.is_demo && (
            <span
              className="max-w-[calc(100%-2.75rem)] bg-burgundy px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wideish text-cream"
              aria-label={dict.product.demoNote}
              title={dict.product.demoNote}
            >
              {dict.product.demoBadge}
            </span>
          )}
          {isNew && (
            <span className="bg-pistachio px-2.5 py-1 text-[9px] font-semibold uppercase tracking-luxe text-chocolate backdrop-blur-sm">
              {dict.product.new}
            </span>
          )}
          {hasSale && (
            <span className="bg-chocolate px-2.5 py-1 text-[9px] font-semibold uppercase tracking-luxe text-cream">
              {dict.product.sale}
            </span>
          )}
        </div>

        <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void toggleFavorite(product)}
            className={cn("product-action", favorite && "bg-chocolate text-cream hover:bg-chocolate")}
            aria-label={`${dict.favorites.title}: ${name}`}
            aria-pressed={favorite}
          >
            <Heart className="h-4 w-4" aria-hidden strokeWidth={1.4} fill={favorite ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            onClick={openQuickView}
            className="product-action"
            aria-label={`${dict.home.quickView}: ${name}`}
          >
            <Eye className="h-4 w-4" aria-hidden strokeWidth={1.4} />
          </button>
        </div>

        {outOfStock && (
          <div className="absolute inset-0 z-[5] flex items-center justify-center bg-cream/65 backdrop-blur-[1px]">
            <span className="border border-chocolate/20 bg-cream/90 px-4 py-2 text-[10px] uppercase tracking-luxe text-chocolate">
              {dict.product.outOfStock}
            </span>
          </div>
        )}

        {!outOfStock && (
          <div
            className={cn(
              "absolute inset-x-0 bottom-0 z-10 border-t border-line bg-cream/95 backdrop-blur-sm transition-all duration-500 ease-silk",
              "translate-y-0 md:translate-y-full md:group-hover:translate-y-0 md:group-focus-within:translate-y-0",
              (picking || quickView) && "md:translate-y-0"
            )}
          >
            {picking ? (
              <div className="p-3">
                <p className="mb-2 text-center text-[9px] uppercase tracking-luxe text-muted">{dict.product.selectSize}</p>
                {sizeButtons}
              </div>
            ) : (
              <button
                type="button"
                onClick={openPicker}
                className="flex h-11 w-full items-center justify-center gap-2 text-[10px] font-semibold uppercase tracking-luxe text-chocolate transition-colors hover:text-bronze"
              >
                {added ? (
                  <>
                    <Check className="h-4 w-4 text-bronze" aria-hidden strokeWidth={1.4} />
                    <span className="text-chocolate">{dict.product.addedToCart}</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" aria-hidden strokeWidth={1.4} />
                    {dict.product.addToCart}
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 space-y-1">
        {product.category && (
          <p className="text-[9px] uppercase tracking-luxe text-chocolate/90">
            {locale === "uz" ? product.category.name_uz : product.category.name_ru}
          </p>
        )}
        <h3 className="text-[13px] leading-snug text-chocolate">
          <Link href={href} className="transition-colors hover:text-bronze">
            {name}
          </Link>
        </h3>
        <Price product={product} locale={locale} />
        {availableSizes.length > 0 && (
          <p className="pt-0.5 text-[10px] tracking-wide text-muted-dark">
            {availableSizes.filter(([, inStock]) => inStock).map(([size]) => size).join(" · ")}
          </p>
        )}
      </div>

      <Modal open={quickView} onClose={() => setQuickView(false)} title={name} closeLabel={dict.common.close}>
        <div className="grid gap-6 sm:grid-cols-[180px_1fr]">
          <div className="img-frame relative aspect-[3/4] bg-pistachio/30">
            {image ? (
              <Image src={image.url} alt={name} fill sizes="180px" className="object-cover" />
            ) : null}
          </div>
          <div className="flex flex-col">
            {product.category && <p className="eyebrow">{locale === "uz" ? product.category.name_uz : product.category.name_ru}</p>}
            <div className="mt-2">
              <Price product={product} locale={locale} large />
            </div>
            <p className="mt-4 line-clamp-3 text-[13px] leading-relaxed text-muted">
              {locale === "uz" ? product.description_uz : product.description_ru}
            </p>
            <div className="mt-6">
              <p className="field-label">{dict.product.selectSize}</p>
              {sizeButtons}
            </div>
            <Link href={href} onClick={() => setQuickView(false)} className="line-link mt-7 self-start">
              {dict.home.quickView}
              <X className="hidden" aria-hidden />
            </Link>
          </div>
        </div>
      </Modal>
    </article>
  );
}
