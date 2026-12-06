import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : "ru");
  return { title: dict.info.returnsTitle, alternates: { canonical: `/${locale}/returns` } };
}

export default async function ReturnsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  return (
    <InfoLayout eyebrow="CLOTHES" title={dict.info.returnsTitle} lead={dict.info.returnsLead} draft={dict.info.aboutDraft}>
      <p>{dict.info.returnsText1}</p>
      <p>{dict.info.returnsText2}</p>
    </InfoLayout>
  );
}