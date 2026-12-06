import Image from "next/image";
import { getStore } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { parseCatalogParams, collectColors } from "@/lib/catalog-params";
import { CatalogView } from "@/components/products/catalog-view";
import type { Gender } from "@/types";

export async function GenderSection({
  gender,
  locale,
  searchParams,
}: {
  gender: Gender;
  locale: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  const store = getStore();
  const params = await searchParams;
  const { state, filters } = parseCatalogParams(params, gender);

  const [result, categories, allInSection] = await Promise.all([
    store.listProducts(filters),
    store.listCategories(gender),
    store.listProducts({ gender, perPage: 48 }),
  ]);

  const title = gender === "women" ? dict.catalog.womenTitle : dict.catalog.menTitle;
  const subtitle = gender === "women" ? dict.catalog.womenSubtitle : dict.catalog.menSubtitle;
  const image = gender === "women" ? "/images/women-editorial.jpg" : "/images/men-editorial.jpg";

  return (
    <>
      <section className="relative flex h-[42svh] min-h-[300px] items-end overflow-hidden">
        <Image
          src={image}
          alt={title}
          fill
          priority
          sizes="100vw"
          className="object-cover object-[center_25%]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-cream via-cream/65 to-cream/10" aria-hidden />
        <div className="container-site relative pb-10">
          <p className="eyebrow">{gender === "women" ? "Women Collection" : "Men Collection"}</p>
          <h1 className="mt-3 font-display text-4xl font-light uppercase tracking-wideish text-chocolate md:text-6xl">
            {title}
          </h1>
          <p className="mt-3 max-w-xl text-[14px] text-chocolate/70">{subtitle}</p>
        </div>
      </section>

      <CatalogView
        locale={l}
        dict={dict}
        result={result}
        categories={categories}
        colors={collectColors(allInSection.products)}
        state={state}
        lockGender={gender}
      />
    </>
  );
}