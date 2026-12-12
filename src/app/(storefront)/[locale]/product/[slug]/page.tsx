import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getStore } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { effectivePrice, totalStock, type Product } from "@/types";
import { recommendCompleteLook, recommendSimilarProducts } from "@/lib/looks/recommend";
import { pickEffectiveGuides } from "@/lib/sizing/guides";
import { Price } from "@/components/products/price";
import { ProductGallery } from "@/components/products/product-gallery";
import { PurchasePanel } from "@/components/products/purchase-panel";
import { ProductCard } from "@/components/products/product-card";
import { ProductViewTracker } from "@/components/products/product-view-tracker";
import { CompleteLook } from "@/components/products/complete-look";
import { Reveal } from "@/components/ui/reveal";
import { brandConfig } from "@/lib/brand/config";

interface PageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const store = getStore();
  const product = await store.getProductBySlug(slug);
  if (!product) return { title: brandConfig.name };
  const name = l === "uz" ? product.name_uz : product.name_ru;
  const description = (l === "uz" ? product.description_uz : product.description_ru).slice(0, 160);
  const image = product.images?.[0]?.url;
  return {
    title: name,
    description,
    alternates: {
      canonical: `/${l}/product/${slug}`,
      languages: { ru: `/ru/product/${slug}`, uz: `/uz/product/${slug}` },
    },
    openGraph: {
      type: "website",
      title: `${name} — ${brandConfig.name}`,
      description,
      images: !product.is_demo && image ? [{ url: image }] : undefined,
    },
    robots: product.is_demo ? { index: false, follow: true } : undefined,
  };
}

export default async function ProductPage({ params }: PageProps) {
  const { locale, slug } = await params;
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const dict = await getDictionary(l);
  const store = getStore();
  const product = await store.getProductBySlug(slug);
  if (!product) notFound();

  const [related, settings, sizeGuides, outfits, catalog] = await Promise.all([
    store.getRelatedProducts(product, 4),
    store.getSettings(),
    store.listSizeGuides(product.id, product.category_id),
    store.listOutfits(product.gender),
    store.listProducts({ gender: product.gender, inStockOnly: true, perPage: 48 }),
  ]);
  // An individual product guide overrides the category guide; never mix the
  // two grids in the finder or in the displayed size table.
  const effectiveSizeGuides = pickEffectiveGuides(sizeGuides, product.id);
  const name = l === "uz" ? product.name_uz : product.name_ru;
  const description = l === "uz" ? product.description_uz : product.description_ru;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  // Admin-authored looks win over the automatic suggestion. A look that
  // contains this product is preferred; otherwise a real look from the same
  // gender/category is used. Only active joined products are rendered.
  const manualOutfit =
    outfits.find((outfit) =>
      outfit.items?.some((item) => item.product_id === product.id && item.product?.is_active)
    ) ??
    outfits.find((outfit) =>
      outfit.items?.some(
        (item) => item.product?.is_active && item.product.category_id === product.category_id
      )
    );
  const manualProducts = (manualOutfit?.items ?? [])
    .map((item) => item.product)
    .filter((item): item is Product => Boolean(item && item.is_active));
  const manualTitle = manualOutfit
    ? l === "uz" ? manualOutfit.title_uz : manualOutfit.title_ru
    : undefined;
  const manualDescription = manualOutfit
    ? l === "uz" ? manualOutfit.description_uz : manualOutfit.description_ru
    : undefined;
  const autoProducts = recommendCompleteLook(product, catalog.products, 3, outfits);
  // Same-category alternatives (e.g. another dress) belong here, never in the
  // automatically assembled look. The store already ranks them first.
  const rankedSimilar = recommendSimilarProducts(
    product,
    related,
    4,
    autoProducts.map((item) => item.id),
    outfits
  );
  // The store already provides same-gender neighbours; keep them as a fallback
  // so the section never disappears just because no category metadata matched.
  const similarProducts =
    rankedSimilar.length > 0
      ? rankedSimilar
      : related
          .filter(
            (item) =>
              item.id !== product.id &&
              item.is_active &&
              item.gender === product.gender &&
              totalStock(item) > 0 &&
              !autoProducts.some((chosen) => chosen.id === item.id)
          )
          .slice(0, 4);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    image: (product.images ?? []).map((i) =>
      i.url.startsWith("http") ? i.url : `${siteUrl}${i.url}`
    ),
    sku: product.variants?.[0]?.sku,
    brand: { "@type": "Brand", name: brandConfig.name },
    offers: {
      "@type": "Offer",
      priceCurrency: "UZS",
      price: effectivePrice(product),
      availability: (product.variants ?? []).some((v) => v.stock_quantity > 0)
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      url: `${siteUrl}/${l}/product/${product.slug}`,
    },
  };

  const infoRows = [
    {
      title: dict.info.deliveryTitle,
      body: dict.info.deliveryLead,
      note: dict.checkout.deliveryMethodHint,
    },
    {
      title: dict.info.returnsTitle,
      body: dict.info.returnsLead,
      note: undefined,
    },
  ];

  return (
    <div className="container-site pt-7 md:pt-12">
      <ProductViewTracker productId={product.id} />
      {!product.is_demo && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-luxe text-chocolate">
        <Link href={`/${l}`} className="transition-colors duration-300 hover:text-chocolate">{dict.nav.home}</Link>
        <ChevronRight className="h-3 w-3 text-bronze" aria-hidden />
        <Link href={`/${l}/${product.gender}`} className="transition-colors duration-300 hover:text-chocolate">
          {product.gender === "women" ? dict.nav.women : dict.nav.men}
        </Link>
        {product.category && (
          <>
            <ChevronRight className="h-3 w-3 text-bronze" aria-hidden />
            <Link
              href={`/${l}/${product.gender}?category=${product.category.slug}`}
              className="transition-colors duration-300 hover:text-chocolate"
            >
              {l === "uz" ? product.category.name_uz : product.category.name_ru}
            </Link>
          </>
        )}
      </nav>

      <div className="mt-8 grid gap-12 lg:mt-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-16 xl:gap-24">
        <Reveal className="min-w-0">
          <p className="section-kicker mb-5">{dict.product.gallery}</p>
          <ProductGallery
            images={product.images ?? []}
            locale={l}
            zoomHint={dict.product.zoomHint}
            closeLabel={dict.common.close}
            previousLabel={dict.product.imagePrevious}
            nextLabel={dict.product.imageNext}
            demoLabel={product.is_demo ? dict.product.demoImageLabel : undefined}
          />
        </Reveal>

        <Reveal delay={100} className="min-w-0">
          <div className="lg:sticky lg:top-28">
            {product.is_demo && (
              <p className="mb-6 border-l-2 border-bronze bg-pistachio/40 px-4 py-3 text-[11px] leading-relaxed text-chocolate">
                {dict.product.demoNote}
              </p>
            )}
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-bronze" aria-hidden />
              <p className="eyebrow">
                 {product.category ? (l === "uz" ? product.category.name_uz : product.category.name_ru) : brandConfig.name}
              </p>
            </div>
            <h1 className="editorial-title mt-5 text-[clamp(2.5rem,4.5vw,4.5rem)] text-chocolate">
              {name}
            </h1>
            <div className="mt-7 border-y border-line py-5">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-luxe text-chocolate">
                {dict.catalog.price}
              </p>
              <Price product={product} locale={l} large />
            </div>

            <div className="mt-8">
              <PurchasePanel
                product={product}
                locale={l}
                dict={dict}
                sizeGuides={effectiveSizeGuides}
                sizeGuideEnabled={true}
              />
            </div>

            <div className="mt-8 space-y-5">
              <div>
                <h2 className="field-label mb-2">{dict.product.description}</h2>
                <p className="max-w-prose text-[13px] leading-[1.8] text-chocolate">{description}</p>
              </div>
              {product.variants?.[0] && (
                <p className="text-[11px] uppercase tracking-wideish text-chocolate">
                  {dict.product.sku}: {product.variants[0].sku.split("-").slice(0, 2).join("-")}
                </p>
              )}
            </div>

            <div className="mt-8 border-t border-line">
              {settings.size_guide_enabled && (l === "uz" ? settings.size_guide_uz : settings.size_guide_ru) && (
                <details className="group border-b border-line/80">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-[11px] font-semibold uppercase tracking-luxe text-chocolate transition-colors duration-300 hover:text-espresso">
                    <span>{dict.product.sizeGuide}</span>
                    <span className="text-lg font-light leading-none text-bronze transition-transform duration-500 ease-silk group-open:rotate-45"> +</span>
                  </summary>
                  <p className="pb-5 whitespace-pre-line text-[12px] leading-relaxed text-chocolate">
                    {l === "uz" ? settings.size_guide_uz : settings.size_guide_ru}
                  </p>
                </details>
              )}
              {infoRows.map((row) => (
                <details key={row.title} className="group border-b border-line/80">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-[11px] font-semibold uppercase tracking-luxe text-chocolate transition-colors duration-300 hover:text-espresso">
                    <span>{row.title}</span>
                    <span className="text-lg font-light leading-none text-bronze transition-transform duration-500 ease-silk group-open:rotate-45"> +</span>
                  </summary>
                  <div className="space-y-2 pb-5 text-[12px] leading-relaxed text-chocolate">
                    <p>{row.body}</p>
                    {row.note && <p className="text-chocolate">{row.note}</p>}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </Reveal>
      </div>

      {/* Complete the look: manual outfits are preferred over automatic picks */}
      {manualProducts.length > 0 ? (
        <CompleteLook
          products={manualProducts}
          locale={l}
          dict={dict}
          heading={dict.look.manual}
          title={manualTitle}
          description={manualDescription || undefined}
        />
      ) : (
        <CompleteLook
          products={autoProducts}
          locale={l}
          dict={dict}
          heading={dict.look.auto}
        />
      )}

      {/* Related */}
      {similarProducts.length > 0 && (
        <section className="mt-28 border-t border-line pt-12 md:mt-36">
          <Reveal>
            <h2 className="editorial-title text-3xl uppercase text-chocolate md:text-5xl">
              {dict.product.related}
            </h2>
          </Reveal>
          <div className="mt-10 grid grid-cols-2 gap-x-5 gap-y-12 md:grid-cols-4">
            {similarProducts.map((p, i) => (
              <Reveal key={p.id} delay={i * 80}>
                <ProductCard product={p} locale={l} dict={dict} />
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
