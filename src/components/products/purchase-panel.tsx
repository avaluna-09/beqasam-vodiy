"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageCircle, Minus, Plus, ShoppingBag } from "lucide-react";
import type { Product, SizeGuide } from "@/types";
import { effectivePrice } from "@/types";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import { sortSizes } from "@/lib/sizing/sort";
import { cn } from "@/lib/utils";
import { remainingStock } from "@/lib/cart/stock";
import { useCart } from "@/components/cart/cart-context";
import { SizeFinder } from "@/components/products/size-finder";

export function PurchasePanel({
  product,
  locale,
  dict,
  sizeGuides = [],
  sizeGuideEnabled = true,
}: {
  product: Product;
  locale: Locale;
  dict: Dictionary;
  sizeGuides?: SizeGuide[];
  sizeGuideEnabled?: boolean;
}) {
  const router = useRouter();
  const { addItem, items } = useCart();
  const variants = useMemo(() => product.variants ?? [], [product.variants]);
  const cartByVariant = useMemo(
    () => new Map(items.map((item) => [item.variantId, item.quantity])),
    [items]
  );

  const colors = useMemo(() => {
    const map = new Map<string, { name: string; stock: number }>();
    for (const v of variants) {
      const entry = map.get(v.color_hex) ?? { name: v.color_name, stock: 0 };
      entry.stock += v.stock_quantity;
      map.set(v.color_hex, entry);
    }
    return [...map.entries()].map(([hex, info]) => ({ hex, ...info }));
  }, [variants]);

  const sizes = useMemo(() => sortSizes([...new Set(variants.map((v) => v.size))]), [variants]);

  const [color, setColor] = useState<string | null>(colors.length === 1 ? colors[0].hex : null);
  const [size, setSize] = useState<string | null>(sizes.length === 1 ? sizes[0] : null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const selectedVariant = variants.find(
    (v) => v.size === size && (color ? v.color_hex === color : true) && v.stock_quantity > 0
  ) ?? variants.find((v) => v.size === size && v.color_hex === color) ?? null;

  const inCart = selectedVariant ? cartByVariant.get(selectedVariant.id) ?? 0 : 0;
  // Stock minus what is already reserved in the cart for THIS variant.
  const maxQty = selectedVariant ? remainingStock(selectedVariant.stock_quantity, inCart) : 0;
  const canBuy = Boolean(selectedVariant && selectedVariant.stock_quantity > 0 && maxQty > 0);

  // Recommendation uses the same colour's live stock, not a static size list.
  const availableSizesForRecommendation = useMemo(() => {
    const inColor = color
      ? variants.filter((v) => v.color_hex === color)
      : variants;
    const set = new Set<string>();
    for (const v of inColor) {
      if (v.stock_quantity > 0 && v.size) set.add(v.size);
    }
    return [...set];
  }, [variants, color]);

  const fitPreference = useMemo<"relaxed" | "regular" | "fitted">(() => {
    const source = sizeGuides.find((g) => g.fit_preference)?.fit_preference ?? product.category?.fit_preference;
    return source === "relaxed" || source === "fitted" ? source : "regular";
  }, [sizeGuides, product.category?.fit_preference]);

  function sizeAvailable(s: string): boolean {
    return variants.some((v) => v.size === s && (!color || v.color_hex === color) && v.stock_quantity > 0);
  }
  function colorAvailable(hex: string): boolean {
    return variants.some((v) => v.color_hex === hex && (!size || v.size === size) && v.stock_quantity > 0);
  }

  function buildCartItem() {
    if (!selectedVariant) return null;
    return {
      productId: product.id,
      variantId: selectedVariant.id,
      slug: product.slug,
      name: locale === "uz" ? product.name_uz : product.name_ru,
      image: product.images?.[0]?.url ?? "",
      size: selectedVariant.size,
      color: selectedVariant.color_name,
      colorHex: selectedVariant.color_hex,
      unitPrice: effectivePrice(product),
      stock: selectedVariant.stock_quantity,
      quantity: Math.min(quantity, maxQty),
    };
  }

  function handleAdd() {
    const item = buildCartItem();
    if (!item) return;
    addItem(item);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2200);
  }

  function handleBuyNow() {
    const item = buildCartItem();
    if (!item) return;
    addItem(item);
    router.push(`/${locale}/checkout`);
  }

  function handleAskSeller() {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("clothes:ask-seller", {
        detail: {
          productId: product.id,
          slug: product.slug,
          name: locale === "uz" ? product.name_uz : product.name_ru,
          image: product.images?.[0]?.url ?? null,
          price: effectivePrice(product),
          variantId: selectedVariant?.id ?? null,
          size: selectedVariant?.size ?? size,
          color: selectedVariant?.color_name ?? colors.find((c) => c.hex === color)?.name ?? null,
          colorHex: selectedVariant?.color_hex ?? color,
        },
      })
    );
  }

  const stock = selectedVariant?.stock_quantity ?? null;

  return (
    <div className="space-y-7">
      {/* Color */}
      {colors.length > 0 && (
        <div className="border-b border-line pb-7">
          <p className="field-label mb-4">
            {dict.product.color}
            {color && <span className="ml-2 normal-case tracking-normal text-chocolate">{colors.find((c) => c.hex === color)?.name}</span>}
          </p>
          <div className="flex flex-wrap gap-3">
            {colors.map((c) => {
              const available = colorAvailable(c.hex);
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => { setColor(c.hex); setQuantity(1); }}
                  disabled={!available && c.hex !== color}
                  title={c.name}
                  aria-label={`${dict.product.color}: ${c.name}${available ? "" : ` — ${dict.product.unavailable}`}`}
                  aria-pressed={color === c.hex}
                  className={cn(
                    "relative h-9 w-9 rounded-full border border-chocolate/15 transition-all duration-300 ease-silk",
                    color === c.hex
                      ? "scale-105 ring-1 ring-chocolate ring-offset-2 ring-offset-cream"
                      : "hover:scale-105 hover:ring-1 hover:ring-bronze",
                    !available && "opacity-40"
                  )}
                  style={{ backgroundColor: c.hex }}
                >
                  {!available && (
                    <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
                      <span className="h-[2px] w-7 rotate-45 bg-cream/80" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {!color && colors.length > 1 && (
            <p className="mt-3 text-[11px] text-chocolate">{dict.product.selectColor}</p>
          )}
        </div>
      )}

      {/* Size */}
      <div className="border-b border-line pb-7">
        <p className="field-label mb-4">{dict.product.size}</p>
        <div className="flex flex-wrap gap-2">
          {sizes.map((s) => {
            const available = sizeAvailable(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => { setSize(s); setQuantity(1); }}
                disabled={!available}
                aria-pressed={size === s}
                aria-label={`${dict.product.size} ${s}${available ? "" : ` — ${dict.product.unavailable}`}`}
                className={cn(
                  "h-12 min-w-14 border px-3 text-[12px] font-medium tracking-wideish transition-all duration-300 ease-silk",
                  size === s
                    ? "border-chocolate bg-chocolate text-cream"
                    : available
                      ? "border-line bg-cream text-chocolate hover:border-bronze hover:text-espresso"
                      : "cursor-not-allowed border-line text-chocolate line-through opacity-50"
                )}
              >
                {s}
              </button>
            );
          })}
        </div>
        {!size && sizes.length > 1 && (
          <p className="mt-3 text-[11px] text-chocolate">{dict.product.selectSize}</p>
        )}
      </div>

      {sizeGuideEnabled && (
        <SizeFinder
          guides={sizeGuides}
          locale={locale}
          dict={dict}
          defaultFit={fitPreference}
          availableSizes={availableSizesForRecommendation}
          onPick={(next) => {
            setSize(next);
            setQuantity(1);
          }}
        />
      )}

      {/* Stock */}
      <div aria-live="polite">
        {selectedVariant ? (
          stock! <= 0 ? (
            <p className="text-[12px] text-chocolate">{dict.product.outOfStock}</p>
          ) : maxQty <= 0 ? (
            <p className="text-[12px] text-chocolate" role="status">
              {dict.product.cartLimitReached}
            </p>
          ) : (
            <p className="flex flex-wrap items-center gap-2 text-[12px] text-chocolate">
              <Check className="h-4 w-4 text-bronze" aria-hidden />
              {stock! <= 2
                ? `${dict.product.lowStock} · ${dict.product.stockLeft.replace("{n}", String(stock))}`
                : dict.product.inStock}
              <span className="text-muted-dark">
                · {dict.cart.available.replace("{n}", String(maxQty))}
              </span>
            </p>
          )
        ) : (
          <p className="text-[12px] text-chocolate">
            {colors.length > 1 && !color ? dict.product.selectColor : dict.product.selectSize}
          </p>
        )}
      </div>

      {/* Quantity + actions */}
      <div className="flex flex-wrap items-stretch gap-3">
        <div className="flex h-[52px] items-center border border-line bg-cream">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={!canBuy || quantity <= 1}
            className="flex h-full w-11 items-center justify-center text-chocolate transition-colors duration-300 hover:text-espresso disabled:opacity-30"
            aria-label={`${dict.product.quantity} −`}
          >
            <Minus className="h-4 w-4" aria-hidden />
          </button>
          <span className="w-10 text-center text-[15px] font-medium tabular-nums" aria-live="polite">
            {quantity}
          </span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
            disabled={!canBuy || quantity >= maxQty}
            className="flex h-full w-11 items-center justify-center text-chocolate transition-colors duration-300 hover:text-espresso disabled:opacity-30"
            aria-label={`${dict.product.quantity} +`}
          >
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <button type="button" onClick={handleAdd} disabled={!canBuy} className="btn-primary btn-lg flex-1">
          {added ? (
            <>
              <Check className="h-4 w-4" aria-hidden />
              {dict.product.addedToCart}
            </>
          ) : (
            <>
              <ShoppingBag className="h-4 w-4" aria-hidden />
              {dict.product.addToBag}
            </>
          )}
        </button>
      </div>

      <button type="button" onClick={handleBuyNow} disabled={!canBuy} className="btn-outline btn-lg w-full">
        {dict.product.buyNow}
      </button>

      <button type="button" onClick={handleAskSeller} className="line-link w-full justify-center py-2">
        <MessageCircle className="h-4 w-4" aria-hidden />
        {dict.product.askSeller}
      </button>

      {added && (
        <button
          type="button"
          onClick={() => router.push(`/${locale}/cart`)}
          className="line-link text-[11px]"
        >
          {dict.product.viewCart} →
        </button>
      )}
    </div>
  );
}
