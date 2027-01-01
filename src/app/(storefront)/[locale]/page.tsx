import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { getStore } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { ProductCard } from "@/components/products/product-card";
import { Reveal } from "@/components/ui/reveal";
import { Hero3DAccents } from "@/components/ui/hero-3d-accents";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  const store = getStore();

  const { products } = await store.listProducts({ sort: "newest", perPage: 8 });

  return (
    <>
      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden bg-pistachio">
        <Hero3DAccents />
        <div className="pointer-events-none absolute inset-y-0 left-[7%] hidden w-px bg-bronze/25 lg:block" aria-hidden />
        <div className="pointer-events-none absolute inset-y-0 right-[7%] hidden w-px bg-bronze/25 lg:block" aria-hidden />

        <div className="container-site relative z-10 grid min-h-[92svh] grid-cols-12 items-center gap-y-12 pb-16 pt-28 md:pb-20 lg:gap-x-12 lg:pt-32">
          <div className="relative z-10 col-span-12 lg:col-span-6">
            <Reveal>
              <p className="section-kicker">{dict.hero.eyebrow}</p>
            </Reveal>

            <Reveal delay={80}>
              <h1 className="editorial-title mt-7 text-[19vw] uppercase text-chocolate sm:text-[15vw] lg:text-[170px]">
                {dict.hero.title}
              </h1>
            </Reveal>

            <Reveal delay={160}>
              <div className="mt-7 max-w-xl border-t border-chocolate/25 pt-6">
                <p className="text-[11px] font-semibold uppercase tracking-editorial text-chocolate md:text-[13px]">
                  {dict.hero.tagline}
                </p>
                <p className="mt-3 text-[14px] leading-relaxed text-espresso/70">
                  {dict.hero.subtitle}
                </p>
              </div>
            </Reveal>

            <Reveal delay={240}>
              <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
                <Link
                  href={`/${l}/catalog`}
                  className="group inline-flex items-center gap-3 border-b border-chocolate pb-2 text-[11px] font-semibold uppercase tracking-luxe text-chocolate transition-all duration-500 ease-silk hover:border-bronze hover:text-bronze"
                >
                  {dict.hero.cta}
                  <ArrowRight className="h-4 w-4 transition-transform duration-500 group-hover:translate-x-1" aria-hidden strokeWidth={1.4} />
                </Link>
                <Link href={`/${l}/women`} className="line-link">
                  {dict.hero.ctaWomen}
                </Link>
                <Link href={`/${l}/men`} className="line-link">
                  {dict.hero.ctaMen}
                </Link>
              </div>
            </Reveal>

            <Reveal delay={320}>
              <div className="mt-14 hidden items-center gap-5 lg:flex">
                <span className="h-px w-14 bg-bronze" aria-hidden />
                <p className="text-[10px] uppercase tracking-luxe text-chocolate/60">
                  01 / 04 — The new season
                </p>
              </div>
            </Reveal>
          </div>

          <div className="relative col-span-12 lg:col-span-6">
            <div className="relative ml-auto aspect-[4/5] w-full max-w-[560px] overflow-hidden bg-cream">
              <Image
                src="/images/hero.jpg"
                alt={l === "uz" ? "CLOTHES yangi mavsum kampaniyasi" : "Кампания новой коллекции CLOTHES"}
                fill
                priority
                sizes="(min-width: 1024px) 42vw, 100vw"
                className="object-cover object-[center_25%] animate-image-in"
              />
              <span className="absolute left-5 top-5 bg-cream/90 px-3 py-2 text-[9px] font-semibold uppercase tracking-luxe text-chocolate backdrop-blur-sm">
                Editorial / 01
              </span>
            </div>

            <div className="absolute -bottom-12 -left-14 hidden w-52 border border-champagne/70 bg-cream p-1.5 lg:block">
              <div className="relative aspect-[4/3]">
                <Image
                  src="/images/p-m-knit.jpg"
                  alt={l === "uz" ? "Erkaklar kolleksiyasi detali" : "Деталь мужской коллекции"}
                  fill
                  sizes="200px"
                  className="object-cover"
                />
              </div>
              <p className="px-2 py-2 text-[9px] uppercase tracking-luxe text-chocolate">
                Women / Men
              </p>
            </div>

            <div className="absolute -right-5 top-12 hidden h-24 w-24 border border-champagne/60 lg:block" aria-hidden />

            <div className="pointer-events-none absolute -bottom-8 right-0 hidden items-center gap-2 text-[9px] uppercase tracking-editorial text-chocolate/45 lg:flex">
              Scroll
              <ArrowDown className="h-3 w-3" aria-hidden strokeWidth={1.2} />
            </div>
          </div>
        </div>
      </section>

      {/* ================= HOUSE NOTE ================= */}
      <section className="border-b border-line bg-cream">
        <div className="container-site grid gap-6 py-9 md:grid-cols-[190px_1fr_auto] md:items-center md:py-11">
          <p className="section-kicker">{l === "uz" ? "CLOTHES uyi" : "Дом CLOTHES"}</p>
          <p className="font-display text-2xl font-light leading-snug text-chocolate md:text-3xl">
            {l === "uz"
              ? "Sokin chiziqlar, boy tuzilma va oʻzingizga mos garderob."
              : "Спокойные линии, выразительная фактура и гардероб для вашего ритма."}
          </p>
          <p className="hidden text-[10px] uppercase tracking-luxe text-chocolate/90 md:block">
            Pistachio / Bronze
          </p>
        </div>
      </section>

      {/* ================= WOMEN / MEN ================= */}
      <section className="container-site py-20 md:py-32" aria-label="Collections">
        <div className="grid gap-12 md:grid-cols-12 md:gap-8">
          <Reveal className="md:col-span-7">
            <Link href={`/${l}/women`} className="group block">
              <div className="img-frame aspect-[4/5] bg-pistachio/30 md:aspect-[5/6]">
                <Image
                  src="/images/collection-women.jpg"
                  alt={l === "uz" ? "Ayollar kolleksiyasi" : "Женская коллекция"}
                  fill
                  sizes="(min-width: 768px) 58vw, 100vw"
                  className="product-image"
                />
                <span className="absolute left-5 top-5 bg-pistachio px-3 py-2 text-[9px] font-semibold uppercase tracking-luxe text-chocolate">
                  01 / Women
                </span>
              </div>
              <div className="mt-6 flex items-end justify-between gap-6 border-t border-chocolate/15 pt-5">
                <div>
                  <p className="eyebrow">WOMEN COLLECTION</p>
                  <h2 className="editorial-title mt-2 text-4xl text-chocolate md:text-6xl">
                    {dict.home.womenCollection.split(" ")[0]}
                  </h2>
                  <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-muted">
                    {dict.home.womenSubtitle}
                  </p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-chocolate/25 text-chocolate transition-all duration-500 group-hover:border-chocolate group-hover:bg-chocolate group-hover:text-cream">
                  <ArrowUpRight className="h-4 w-4" aria-hidden strokeWidth={1.4} />
                </span>
              </div>
            </Link>
          </Reveal>

          <Reveal delay={140} className="md:col-span-5 md:pt-28">
            <Link href={`/${l}/men`} className="group block">
              <div className="img-frame aspect-[4/5] bg-pistachio/30">
                <Image
                  src="/images/men-editorial.jpg"
                  alt={l === "uz" ? "Erkaklar kolleksiyasi" : "Мужская коллекция"}
                  fill
                  sizes="(min-width: 768px) 42vw, 100vw"
                  className="product-image"
                />
                <span className="absolute left-5 top-5 bg-pistachio px-3 py-2 text-[9px] font-semibold uppercase tracking-luxe text-chocolate">
                  02 / Men
                </span>
              </div>
              <div className="mt-6 flex items-end justify-between gap-6 border-t border-chocolate/15 pt-5">
                <div>
                  <p className="eyebrow">MEN COLLECTION</p>
                  <h2 className="editorial-title mt-2 text-4xl text-chocolate md:text-5xl">
                    {dict.home.menCollection.split(" ")[0]}
                  </h2>
                  <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-muted">
                    {dict.home.menSubtitle}
                  </p>
                </div>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-chocolate/25 text-chocolate transition-all duration-500 group-hover:border-chocolate group-hover:bg-chocolate group-hover:text-cream">
                  <ArrowUpRight className="h-4 w-4" aria-hidden strokeWidth={1.4} />
                </span>
              </div>
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ================= NEW ARRIVALS ================= */}
      <section className="border-t border-line bg-cream py-20 md:py-28">
        <div className="container-site">
          <Reveal>
            <div className="flex flex-col gap-6 border-b border-line pb-7 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="section-kicker">New arrivals</p>
                <h2 className="editorial-title mt-4 text-5xl text-chocolate md:text-7xl">
                  {dict.home.newArrivals}
                </h2>
              </div>
              <Link href={`/${l}/catalog?sort=newest`} className="line-link self-start md:self-auto">
                {dict.home.viewAll}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden strokeWidth={1.4} />
              </Link>
            </div>
          </Reveal>
          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-12 md:gap-x-6 lg:grid-cols-4">
            {products.map((product, index) => (
              <Reveal key={product.id} delay={(index % 4) * 70}>
                <ProductCard product={product} locale={l} dict={dict} priority={index < 4} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= EDITORIAL ================= */}
      <section className="grid lg:grid-cols-2">
        <div className="relative min-h-[420px] overflow-hidden bg-pistachio lg:min-h-[760px]">
          <Image
            src="/images/p-w-coat.jpg"
            alt={l === "uz" ? "Editorial obraz" : "Редакционный образ"}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover object-[center_25%]"
          />
          <div className="absolute left-5 top-5 bg-cream/90 px-3 py-2 text-[9px] font-semibold uppercase tracking-luxe text-chocolate">
            Editorial / 02
          </div>
        </div>
        <div className="flex flex-col justify-center bg-pistachio px-6 py-16 sm:px-12 lg:px-16 lg:py-24">
          <Reveal>
            <p className="eyebrow">{dict.home.editorialEyebrow}</p>
            <h2 className="editorial-title mt-8 max-w-[10ch] text-[clamp(2.5rem,12vw,3.75rem)] text-chocolate sm:text-7xl lg:text-[86px]">
              {dict.home.editorialTitle}
            </h2>
            <div className="mt-9 max-w-md border-t border-chocolate/25 pt-7">
              <p className="text-[14px] leading-relaxed text-chocolate/80">
                {dict.home.editorialSubtitle}
              </p>
              <Link
                href={`/${l}/women?category=outerwear`}
                className="group mt-9 inline-flex items-center gap-3 border-b border-chocolate/60 pb-2 text-[11px] font-semibold uppercase tracking-luxe text-chocolate transition-all duration-500 hover:border-bronze hover:text-bronze"
              >
                {dict.home.editorialCta}
                <ArrowUpRight className="h-4 w-4 transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden strokeWidth={1.4} />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================= BRAND STORY ================= */}
      <section className="bg-cream">
        <div className="container-site py-20 md:py-32">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
            <Reveal className="lg:col-span-5">
              <div className="img-frame aspect-[4/3] bg-pistachio/30">
                <Image
                  src="/images/story.jpg"
                  alt={l === "uz" ? "CLOTHES butik koʻrinishi" : "Интерьер CLOTHES"}
                  fill
                  sizes="(min-width: 1024px) 42vw, 100vw"
                  className="product-image"
                />
              </div>
            </Reveal>
            <Reveal delay={120} className="lg:col-span-6 lg:col-start-7">
              <p className="section-kicker">{dict.home.storyEyebrow}</p>
              <h2 className="editorial-title mt-6 max-w-lg text-5xl text-chocolate md:text-6xl">
                {dict.home.storyTitle}
              </h2>
              <p className="mt-7 max-w-lg text-[14px] leading-relaxed text-muted">
                {dict.home.storyText}
              </p>
              <Link href={`/${l}/about`} className="line-link mt-9">
                {dict.home.storyCta}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden strokeWidth={1.4} />
              </Link>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
