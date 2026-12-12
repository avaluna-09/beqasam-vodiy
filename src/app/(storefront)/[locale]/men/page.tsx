import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { GenderSection } from "@/components/storefront/gender-section";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : defaultLocale);
  return {
    title: dict.catalog.menTitle,
    description: dict.catalog.menSubtitle,
    alternates: { canonical: `/${locale}/men`, languages: { ru: "/ru/men", uz: "/uz/men" } },
  };
}

export default async function MenPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  return <GenderSection gender="men" locale={locale} searchParams={searchParams} />;
}
