import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStore } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { ORDER_ACCESS_COOKIE, isValidOrderAccessToken } from "@/lib/order/access";
import { formatPrice } from "@/lib/utils";
import { OrderAccessForm } from "@/components/order/order-access";
import type { OrderStatus } from "@/types";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function formatDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(locale === "uz" ? "uz-UZ" : "ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function OrderTrackPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const { token, error } = await searchParams;

  // Legacy links are exchanged in a route handler before any page renders, so
  // the secret never reaches a Server Component, HTML or client-side props.
  if (token) {
    redirect(
      isValidOrderAccessToken(token)
        ? `/api/order/track-access?token=${encodeURIComponent(token.trim())}&locale=${l}`
        : `/${l}/order/track?error=invalid`
    );
  }

  const dict = await getDictionary(l);
  const store = getStore();

  // Access is granted only by a short-lived httpOnly cookie.
  const cookieToken = (await cookies()).get(ORDER_ACCESS_COOKIE)?.value;
  const accessToken = isValidOrderAccessToken(cookieToken) ? cookieToken.trim() : null;
  const order = accessToken ? await store.getOrderByAccessToken(accessToken) : null;
  const history = order ? await store.getOrderStatusHistory(order.id) : [];
  const statusLabels = dict.order.statusLabels as Record<OrderStatus, string>;

  return (
    <div className="container-site pb-24 pt-16 sm:pt-24">
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow">CLOTHES</p>
        <h1 className="editorial-title mt-5 text-[clamp(2.4rem,6vw,4rem)] text-chocolate">
          {dict.order.trackOrder}
        </h1>
        <p className="mt-5 max-w-xl text-[14px] leading-relaxed text-chocolate">{dict.order.trackIntro}</p>

        <OrderAccessForm
          initialError={error === "invalid" ? dict.order.trackError : undefined}
          labels={{
            token: dict.order.trackToken,
            button: dict.order.trackButton,
            submitting: dict.order.trackSubmitting,
            error: dict.order.trackError,
          }}
        />



        {order && (
          <div className="surface-card relative mt-10 p-6 sm:p-8">
            <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-5">
              <div>
                <p className="eyebrow">#{order.order_number}</p>
                <p className="mt-2 text-[12px] text-chocolate">{formatDate(order.created_at, l)}</p>
              </div>
              <span className="border border-bronze/40 px-3 py-1.5 text-[12px] font-medium text-chocolate">
                {statusLabels[order.order_status] ?? order.order_status}
              </span>
            </div>

            <h2 className="field-label mt-7">{dict.order.summary}</h2>
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {(order.items ?? []).map((item) => (
                <li key={item.id} className="flex justify-between gap-3 py-3 text-[13px]">
                  <span className="min-w-0 text-chocolate">
                    <span className="block break-words text-espresso">{item.product_name_snapshot}</span>
                    {item.size_snapshot} / {item.color_snapshot} × {item.quantity}
                  </span>
                  <span className="shrink-0 tabular-nums text-espresso">{formatPrice(item.line_total_uzs, l)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-baseline justify-between border-t border-line pt-5">
              <span className="text-[11px] font-semibold uppercase tracking-luxe text-chocolate">{dict.order.total}</span>
              <span className="font-display text-2xl tabular-nums text-espresso">
                {formatPrice(order.total_uzs, l)}
              </span>
            </div>

            <h2 className="field-label mt-9">{dict.order.trackHistory}</h2>
            <ol className="mt-4 space-y-4 border-l border-line pl-5">
              {history.map((event) => (
                <li key={event.id} className="relative">
                  <span className="absolute -left-[23px] top-1.5 h-2 w-2 rounded-full border border-bronze bg-cream" aria-hidden />
                  <p className="text-[13px] text-espresso">
                    {statusLabels[event.to_status as OrderStatus] ?? event.to_status}
                  </p>
                  <p className="mt-0.5 text-[11px] text-chocolate">{formatDate(event.created_at, l)}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 border-t border-line pt-5 text-[11px] leading-relaxed text-chocolate">
              {dict.order.trackNote}
            </p>
          </div>
        )}

        <Link href={`/${l}/catalog`} className="line-link mt-10 text-[11px]">
          {dict.order.continueShopping} →
        </Link>
      </div>
    </div>
  );
}
