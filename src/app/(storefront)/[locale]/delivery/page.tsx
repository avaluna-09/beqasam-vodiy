import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";
import { brandConfig, getBrandContent } from "@/lib/brand/config";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : defaultLocale);
  return { title: dict.info.deliveryTitle, alternates: { canonical: `/${locale}/delivery` } };
}

export default async function DeliveryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const dict = await getDictionary(l);
  const copy = getBrandContent(l);
  return (
    <InfoLayout eyebrow={brandConfig.name} title={dict.info.deliveryTitle} lead={dict.info.deliveryLead} draft={copy.draftDelivery}>
      <p>{copy.draftDelivery}</p>
    </InfoLayout>
  );
}
