import type { Metadata } from "next";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";
import { getBrandContent } from "@/lib/brand/config";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const copy = getBrandContent(isLocale(locale) ? locale : defaultLocale);
  return { title: copy.aboutTitle, alternates: { canonical: `/${locale}/about` } };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const copy = getBrandContent(l);
  return (
    <InfoLayout eyebrow={copy.aboutEyebrow} title={copy.aboutTitle} lead={copy.aboutDescription} draft={copy.draftAbout}>
      <p>{copy.aboutDescription}</p>
      <p>{copy.draftAbout}</p>
    </InfoLayout>
  );
}
