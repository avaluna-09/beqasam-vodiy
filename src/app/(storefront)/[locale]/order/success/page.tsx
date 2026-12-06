import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { CheckCircle2 } from "lucide-react";
import { getStore } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { formatPrice } from "@/lib/utils";
import { regionName } from "@/lib/regions";
import { OrderAccessButton } from "@/components/order/order-access";

export const metadata: Metadata = { robots: { index: false } };

export default async function OrderSuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ number?: string }>;
}) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  const { number } = await searchParams;

  const cookieStore = await cookies();
  const ownsOrder = Boolean(number && cookieStore.get("clothes_last_order")?.value === number);

  // Order details are only shown to the browser that created the order.
  const order = ownsOrder && number ? await getStore().getOrderByNumber(number) : null;

  return (
    <div className="container-site flex flex-col items-center pb-24 pt-20 text-center sm:pt-28">
      <span className="flex h-16 w-16 items-center justify-center border border-bronze/50 bg-pistachio/40 text-bronze">
        <CheckCircle2 className="h-7 w-7" strokeWidth={1.25} aria-hidden />
      </span>

      <h1 className="editorial-title mt-8 text-[clamp(2.5rem,7vw,4rem)] text-chocolate">
        {dict.order.successTitle}
      </h1>
      <span className="mt-7 h-px w-16 bg-bronze" aria-hidden />
      <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-chocolate">{dict.order.successText}</p>

      {number && (
        <div className="relative mt-10 w-full max-w-sm border border-line bg-pistachio/30 px-8 py-7 sm:px-12">
          <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
          <p className="eyebrow">{dict.order.number}</p>
          <p className="mt-3 font-display text-3xl tracking-wideish text-chocolate sm:text-4xl">#{number}</p>
        </div>
      )}

      <p className="mt-7 max-w-lg text-[13px] leading-relaxed text-chocolate">{dict.order.statusNote}</p>

      {order && (
        <div className="surface-card relative mt-12 w-full max-w-xl p-6 text-left sm:p-8">
          <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
          <h2 className="eyebrow">{dict.order.summary}</h2>
          <ul className="mt-6 divide-y divide-line border-t border-line">
            {(order.items ?? []).map((i) => (
              <li key={i.id} className="flex justify-between gap-3 py-4 text-[13px]">
                <span className="min-w-0 text-chocolate">
                  <span className="block break-words text-espresso">{i.product_name_snapshot}</span>
                  {i.size_snapshot} / {i.color_snapshot} × {i.quantity}
                </span>
                <span className="shrink-0 tabular-nums text-espresso">{formatPrice(i.line_total_uzs, l)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex justify-between gap-4 border-t border-line pt-5 text-[14px]">
            <span className="text-chocolate">
              {dict.cart.delivery}: {regionName(order.delivery_region, l)}
            </span>
            <span className="shrink-0 tabular-nums text-espresso">
              {order.delivery_fee_uzs == null ? dict.checkout.deliveryTbd : formatPrice(order.delivery_fee_uzs, l)}
            </span>
          </div>
          <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-line pt-5 text-[15px]">
            <span className="text-[11px] font-semibold uppercase tracking-luxe text-chocolate">{dict.order.total}</span>
            <span className="font-display text-2xl tabular-nums text-espresso">{formatPrice(order.total_uzs, l)}</span>
          </div>
          {order.access_token && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="eyebrow">{dict.order.trackLink}</p>
              <OrderAccessButton
                token={order.access_token}
                locale={l}
                label={dict.order.trackOrder}
                errorLabel={dict.order.trackError}
                submittingLabel={dict.order.trackSubmitting}
              />
            </div>
          )}
        </div>
      )}

      <div className="mt-12 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row sm:justify-center">
        <Link href={`/${l}`} className="btn-outline btn-md w-full sm:w-auto sm:min-w-[180px]">
          {dict.order.backHome}
        </Link>
        <Link href={`/${l}/catalog`} className="btn-primary btn-md w-full sm:w-auto sm:min-w-[180px]">
          {dict.order.continueShopping}
        </Link>
      </div>
    </div>
  );
}
