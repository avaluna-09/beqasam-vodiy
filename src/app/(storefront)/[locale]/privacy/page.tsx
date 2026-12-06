import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : "ru");
  return { title: dict.info.privacyTitle, alternates: { canonical: `/${locale}/privacy` } };
}

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  return (
    <InfoLayout eyebrow="CLOTHES" title={dict.info.privacyTitle} draft={dict.info.privacyDraft}>
      <p>{dict.info.privacyText1}</p>
      <p>{dict.info.privacyText2}</p>
      <p>{dict.info.privacyText3}</p>
    </InfoLayout>
  );
}