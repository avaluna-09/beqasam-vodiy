import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : "ru");
  return { title: dict.info.deliveryTitle, alternates: { canonical: `/${locale}/delivery` } };
}

export default async function DeliveryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  return (
    <InfoLayout eyebrow="CLOTHES" title={dict.info.deliveryTitle} lead={dict.info.deliveryLead}>
      <p>{dict.info.deliveryText1}</p>
      <p>{dict.info.deliveryText2}</p>
    </InfoLayout>
  );
}