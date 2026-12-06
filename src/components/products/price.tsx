import { cn, formatPrice } from "@/lib/utils";
import { effectivePrice, type Product } from "@/types";
import type { Locale } from "@/lib/i18n/config";

export function Price({
  product,
  locale,
  className,
  large,
}: {
  product: Pick<Product, "base_price_uzs" | "sale_price_uzs">;
  locale: Locale;
  className?: string;
  large?: boolean;
}) {
  const hasSale =
    product.sale_price_uzs != null &&
    product.sale_price_uzs > 0 &&
    product.sale_price_uzs < product.base_price_uzs;
  return (
    <span className={cn("inline-flex items-baseline gap-2.5", className)}>
      <span className={cn("font-medium tabular-nums text-chocolate", large ? "text-2xl" : "text-[15px]")}>
        {formatPrice(effectivePrice(product), locale)}
      </span>
      {hasSale && (
        <span className={cn("tabular-nums text-muted-dark line-through", large ? "text-base" : "text-[13px]")}>
          {formatPrice(product.base_price_uzs, locale)}
        </span>
      )}
    </span>
  );
}