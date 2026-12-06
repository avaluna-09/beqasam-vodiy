import Link from "next/link";
import { headers } from "next/headers";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";

export default async function StorefrontNotFound() {
  const headerList = await headers();
  const raw = headerList.get("x-locale") ?? "ru";
  const locale: Locale = isLocale(raw) ? raw : "ru";
  const dict = await getDictionary(locale);

  return (
    <div className="container-site flex flex-col items-center py-32 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-4 font-display text-4xl font-light text-chocolate">{dict.product.notFound}</h1>
      <p className="mt-3 max-w-sm text-[14px] text-muted">{dict.product.notFoundText}</p>
      <Link href={`/${locale}/catalog`} className="btn-primary btn-md mt-8">
        {dict.product.backToCatalog}
      </Link>
    </div>
  );
}