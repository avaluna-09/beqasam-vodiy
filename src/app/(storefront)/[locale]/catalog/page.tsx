import type { Metadata } from "next";
import { getStore } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { parseCatalogParams, collectColors } from "@/lib/catalog-params";
import { CatalogView } from "@/components/products/catalog-view";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : defaultLocale);
  return {
    title: dict.catalog.title,
    alternates: { canonical: `/${locale}/catalog`, languages: { ru: "/ru/catalog", uz: "/uz/catalog" } },
  };
}

export default async function CatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const dict = await getDictionary(l);
  const store = getStore();
  const sp = await searchParams;
  const { state, filters } = parseCatalogParams(sp);

  const [result, categoriesWomen, categoriesMen, allProducts] = await Promise.all([
    store.listProducts(filters),
    store.listCategories("women"),
    store.listCategories("men"),
    store.listProducts({ gender: state.gender, perPage: 48 }),
  ]);

  const categories = state.gender === "men" ? categoriesMen : state.gender === "women" ? categoriesWomen : [...categoriesWomen, ...categoriesMen];

  return (
    <>
      <div className="container-site pt-12">
          <p className="eyebrow">{dict.catalog.title}</p>
        <h1 className="mt-3 font-display text-4xl font-light uppercase tracking-wideish text-chocolate md:text-5xl">
          {state.search ? `${dict.catalog.search}: «${state.search}»` : dict.catalog.title}
        </h1>
      </div>
      <CatalogView
        locale={l}
        dict={dict}
        result={result}
        categories={categories}
        colors={collectColors(allProducts.products)}
        state={state}
      />
    </>
  );
}
