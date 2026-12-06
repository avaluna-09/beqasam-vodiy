import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : "ru");
  return { title: dict.info.termsTitle, alternates: { canonical: `/${locale}/terms` } };
}

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  return (
    <InfoLayout eyebrow="CLOTHES" title={dict.info.termsTitle} draft={dict.info.termsDraft}>
      <p>{dict.info.termsText1}</p>
      <p>{dict.info.termsText2}</p>
      <p>{dict.info.termsText3}</p>
    </InfoLayout>
  );
}