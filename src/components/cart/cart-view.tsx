"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { cn, formatPrice } from "@/lib/utils";
import { useCart } from "@/components/cart/cart-context";
import { cartQuantityLimit, cartWithinStock } from "@/lib/cart/stock";
import { useCartStockSync } from "@/lib/cart/use-cart-stock";

export function CartView({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  const { items, subtotal, hydrated, removeItem, setQuantity } = useCart();
  const { status: stockStatus, result: syncResult, retry } = useCartStockSync(locale);

  const notices = [
    syncResult.removed > 0 ? dict.cart.unavailableRemoved : null,
    syncResult.limited > 0 ? dict.cart.quantityAdjusted : null,
  ].filter(Boolean);
  const checkoutReady = stockStatus === "done" && cartWithinStock(items);

  if (!hydrated) {
    return (
      <div className="container-site pb-24 pt-16">
        <div className="skeleton h-3 w-28" />
        <div className="skeleton mt-6 h-12 w-64 sm:w-96" />
        <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14">
          <div className="space-y-8">
            <div className="skeleton h-32 w-full" />
            <div className="skeleton h-32 w-full" />
          </div>
          <div className="skeleton h-64 w-full" />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container-site flex flex-col items-center pb-28 pt-24 text-center">
        <span className="flex h-16 w-16 items-center justify-center border border-bronze/35 text-bronze">
          <ShoppingBag className="h-6 w-6" strokeWidth={1.25} aria-hidden />
        </span>
        <h1 className="editorial-title mt-8 text-4xl text-chocolate sm:text-5xl">{dict.cart.empty}</h1>
        <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-chocolate">{dict.cart.emptyHint}</p>
        <Link href={`/${locale}/catalog`} className="btn-primary btn-md mt-9">
          {dict.cart.continueShopping}
        </Link>
      </div>
    );
  }

  return (
    <div className="container-site pb-24 pt-12 sm:pt-16">
      <span className="block h-px w-12 bg-bronze" aria-hidden />
      <h1 className="editorial-title mt-6 max-w-[18ch] text-[clamp(2.5rem,7vw,4.25rem)] uppercase text-chocolate">
        {dict.cart.title}
      </h1>

      {notices.length > 0 && (
        <div className="mt-8 space-y-2">
          {notices.map((notice) => (
            <p
              key={notice}
              className="border-l-2 border-chocolate/50 bg-pistachio/40 px-5 py-4 text-[13px] leading-relaxed text-chocolate"
              role="status"
            >
              {notice}
            </p>
          ))}
        </div>
      )}

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14 xl:gap-20">
        {/* Items */}
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => {
            const limit = cartQuantityLimit(item.stock, item.quantity);
            const atLimit = limit <= 0 || item.quantity >= limit;
            const stockUnknown = item.stock === undefined;
            const unavailable = item.stock !== undefined && item.stock <= 0;

            return (
              <li key={item.variantId} className="group flex gap-4 py-7 sm:gap-7 sm:py-9">
                <Link
                  href={`/${locale}/product/${item.slug}`}
                  className="img-frame relative h-32 w-24 shrink-0 sm:h-40 sm:w-32"
                >
                  {item.image ? (
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="(max-width: 639px) 96px, 128px"
                      className="product-image object-cover"
                    />
                  ) : (
                    <div className="skeleton h-full w-full" />
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/${locale}/product/${item.slug}`}
                      className="min-w-0 font-display text-[17px] leading-snug text-chocolate transition-colors duration-300 hover:text-espresso sm:text-lg"
                    >
                      {item.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeItem(item.variantId)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center text-bronze transition-colors duration-300 hover:text-chocolate"
                      aria-label={`${dict.cart.remove}: ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    </button>
                  </div>

                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] uppercase tracking-[0.14em] text-chocolate">
                    <span>
                      {dict.cart.size}: {item.size}
                    </span>
                    <span className="text-pistachio" aria-hidden>
                      ·
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 shrink-0 rounded-full border border-bronze/40"
                        style={{ backgroundColor: item.colorHex }}
                        aria-hidden
                      />
                      <span className="min-w-0 break-words">{item.color}</span>
                    </span>
                  </p>

                  <p
                    className={cn(
                      "mt-2 text-[11px] leading-snug",
                      unavailable || stockUnknown ? "text-chocolate" : "text-muted-dark"
                    )}
                    role={unavailable ? "status" : undefined}
                  >
                    {stockUnknown
                      ? dict.cart.stockChecking
                      : unavailable
                        ? dict.cart.unavailableInCart
                        : dict.cart.available.replace("{n}", String(limit))}
                  </p>
                  {!unavailable && !stockUnknown && atLimit && (
                    <p className="mt-1 text-[11px] leading-snug text-chocolate" role="status">
                      {dict.cart.stockLimitReached.replace("{n}", String(limit))}
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap items-end justify-between gap-4 pt-6">
                    <div className="flex h-10 items-center border border-line">
                      <button
                        type="button"
                        onClick={() => setQuantity(item.variantId, item.quantity - 1)}
                        className="flex h-full w-9 items-center justify-center text-chocolate transition-colors duration-300 hover:bg-pistachio/40 hover:text-chocolate disabled:opacity-30"
                        aria-label={`${dict.cart.quantity} −`}
                      >
                        <Minus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
                      </button>
                      <span className="w-8 text-center text-[13px] tabular-nums text-espresso">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity(item.variantId, item.quantity + 1)}
                        disabled={atLimit}
                        className="flex h-full w-9 items-center justify-center text-chocolate transition-colors duration-300 hover:bg-pistachio/40 hover:text-chocolate disabled:cursor-not-allowed disabled:opacity-30"
                        aria-label={`${dict.cart.quantity} +`}
                      >
                        <Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
                      </button>
                    </div>
                    <p className="font-display text-lg tabular-nums text-espresso">
                      {formatPrice(item.unitPrice * item.quantity, locale)}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Summary */}
        <aside className="surface-card relative h-fit p-6 sm:p-8 lg:sticky lg:top-28">
          <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
          <h2 className="eyebrow">{dict.cart.total}</h2>
          <dl className="mt-7 space-y-4 text-[14px]">
            <div className="flex justify-between gap-4">
              <dt className="text-chocolate">{dict.cart.subtotal}</dt>
              <dd className="shrink-0 tabular-nums text-espresso">{formatPrice(subtotal, locale)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="shrink-0 text-chocolate">{dict.cart.delivery}</dt>
              <dd className="text-right text-[12px] leading-snug text-chocolate">{dict.cart.deliveryNote}</dd>
            </div>
          </dl>
          <div className="mt-7 border-t border-line pt-6">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[11px] font-semibold uppercase tracking-luxe text-chocolate">{dict.cart.total}</span>
              <span className="font-display text-2xl tabular-nums text-espresso">{formatPrice(subtotal, locale)}</span>
            </div>
          </div>

          {!checkoutReady && (
            <div
              className="mt-6 border-l-2 border-chocolate/50 bg-pistachio/40 px-4 py-3"
              role="alert"
            >
              <p className="text-[12px] leading-relaxed text-chocolate">
                {stockStatus === "error"
                  ? dict.cart.stockCheckFailed
                  : stockStatus === "checking"
                    ? dict.cart.stockChecking
                    : dict.cart.checkoutBlocked}
              </p>
              {stockStatus === "error" && (
                <button type="button" onClick={retry} className="line-link mt-2 text-[11px]">
                  {dict.cart.retry}
                </button>
              )}
            </div>
          )}

          <Link
            href={`/${locale}/checkout`}
            aria-disabled={!checkoutReady}
            className={cn(
              "btn-primary btn-lg mt-8 w-full",
              !checkoutReady && "pointer-events-none cursor-not-allowed opacity-50"
            )}
          >
            {dict.cart.checkout}
          </Link>
          <Link
            href={`/${locale}/catalog`}
            className="line-link mt-7 w-full justify-center"
          >
            {dict.cart.continueShopping}
          </Link>
        </aside>
      </div>
    </div>
  );
}
