import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { isValidOrderAccessToken } from "@/lib/order/access";
import { OrderAccessForm } from "@/components/order/order-access";
import { OrderTrackingDetails } from "@/components/order/order-tracking-details";
import { brandConfig } from "@/lib/brand/config";
import type { OrderStatus } from "@/types";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function OrderTrackPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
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
  const statusLabels = dict.order.statusLabels as Record<OrderStatus, string>;

  return (
    <div className="container-site pb-24 pt-16 sm:pt-24">
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow">{brandConfig.name}</p>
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

        <OrderTrackingDetails
          locale={l}
          statusLabels={statusLabels}
          labels={{
            summary: dict.order.summary,
            total: dict.order.total,
            history: dict.order.trackHistory,
            note: dict.order.trackNote,
            error: dict.order.trackError,
          }}
        />

        <Link href={`/${l}/catalog`} className="line-link mt-10 text-[11px]">
          {dict.order.continueShopping} →
        </Link>
      </div>
    </div>
  );
}
