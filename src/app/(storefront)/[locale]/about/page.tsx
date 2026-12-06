import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : "ru");
  return { title: dict.info.aboutTitle, alternates: { canonical: `/${locale}/about` } };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  return (
    <InfoLayout eyebrow="CLOTHES" title={dict.info.aboutTitle} lead={dict.info.aboutLead} draft={dict.info.aboutDraft}>
      <p>{dict.info.aboutText1}</p>
      <p>{dict.info.aboutText2}</p>
    </InfoLayout>
  );
}