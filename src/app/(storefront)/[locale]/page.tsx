import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Instagram, Play } from "lucide-react";
import { defaultLocale, isLocale } from "@/lib/i18n/config";
import { brandConfig, getBrandContent } from "@/lib/brand/config";

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getBrandContent(locale);

  return (
    <>
      <section className="relative overflow-hidden bg-deepEmerald text-cream" aria-labelledby="brand-home-title">
        <div className="pointer-events-none absolute inset-0 brand-woven-pattern opacity-30" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-6 top-6 h-px bg-champagne/50 sm:inset-x-10 lg:inset-x-16" aria-hidden="true" />
        <div className="container-site relative grid min-h-[calc(100svh-7rem)] items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_0.82fr] lg:gap-16 lg:py-20">
          <div className="max-w-3xl">
            <p className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-luxe text-champagne sm:text-xs">
              <span className="h-px w-8 bg-champagne" aria-hidden="true" />
              {copy.heroEyebrow}
            </p>
            <h1 id="brand-home-title" className="mt-7 max-w-[11ch] font-display text-[clamp(3.5rem,11vw,8rem)] font-light leading-[0.83] tracking-[-0.045em] text-cream">
              BEQASAM <span className="block text-champagne">VODIY</span>
            </h1>
            <p className="mt-8 font-display text-2xl leading-tight text-cream sm:text-3xl">
              {brandConfig.slogan[locale]}
            </p>
            <p className="mt-5 max-w-xl text-sm leading-7 text-cream/80 sm:text-base">
              {copy.heroDescription}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href={`/${locale}/catalog`} className="inline-flex min-h-12 items-center justify-center gap-3 bg-antiqueGold px-5 text-sm font-semibold text-inkBrand transition-colors hover:bg-warmSand focus-visible:outline-cream">
                {copy.catalogCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a href={brandConfig.social.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-3 border border-cream/50 px-5 text-sm font-medium text-cream transition-colors hover:border-champagne hover:text-champagne focus-visible:outline-cream">
                <Instagram className="h-4 w-4" aria-hidden="true" />
                {copy.instagramCta}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          <figure className="relative mx-auto w-full max-w-[520px] lg:mr-0">
            <div className="relative aspect-[4/5] overflow-hidden border border-champagne/50 bg-heritageGreen shadow-luxe">
              <Image
                src={brandConfig.heroArtwork.src}
                alt={copy.illustrationLabel}
                fill
                priority
                sizes="(min-width: 1024px) 38vw, (min-width: 640px) 70vw, 100vw"
                className="object-cover"
              />
              <span className="absolute left-3 top-3 border border-cream/50 bg-deepEmerald/90 px-3 py-2 text-[9px] font-semibold uppercase tracking-wideish text-cream sm:left-5 sm:top-5">
                {copy.placeholderLabel}
              </span>
            </div>
            <figcaption className="mt-3 text-right text-[10px] leading-relaxed text-heritageGreen">
              {copy.illustrationLabel}
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="container-site py-16 sm:py-20 lg:py-28" aria-labelledby="brand-collections-title">
        <div className="max-w-2xl">
          <p className="section-kicker">{copy.collectionsEyebrow}</p>
          <h2 id="brand-collections-title" className="editorial-title mt-5 text-4xl sm:text-5xl lg:text-6xl">
            {copy.collectionsTitle}
          </h2>
        </div>
        <div className="mt-9 grid gap-5 md:grid-cols-2 md:gap-7">
          {[
            { href: `/${locale}/women`, title: copy.womenTitle, description: copy.womenDescription, index: "01" },
            { href: `/${locale}/men`, title: copy.menTitle, description: copy.menDescription, index: "02" },
          ].map((item) => (
            <Link key={item.href} href={item.href} className="group block focus-visible:outline-deepEmerald">
              <div className="brand-woven-pattern relative flex aspect-[5/3] min-h-56 flex-col justify-between overflow-hidden border border-heritageGreen/20 bg-warmSand p-5 sm:p-8">
                <div className="flex items-start justify-between gap-4">
                  <span className="text-xs font-semibold uppercase tracking-luxe text-heritageGreen">{item.index} / {copy.placeholderLabel}</span>
                  <span className="flex h-10 w-10 items-center justify-center border border-antiqueGold text-deepEmerald transition-colors group-hover:bg-deepEmerald group-hover:text-cream">
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-3xl font-medium leading-tight text-deepEmerald sm:text-4xl">{item.title}</h3>
                  <p className="mt-3 max-w-md text-sm leading-6 text-heritageGreen">{item.description}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-white/30 py-16 sm:py-20 lg:py-24" aria-labelledby="brand-popular-title">
        <div className="container-site">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="section-kicker">{copy.placeholderLabel}</p>
              <h2 id="brand-popular-title" className="editorial-title mt-5 text-4xl sm:text-5xl">{copy.popularTitle}</h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-heritageGreen">{copy.popularDescription}</p>
          </div>
          <div className="mt-9 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {["01", "02", "03", "04"].map((slot) => (
              <div key={slot} className="flex aspect-[4/5] flex-col justify-between border border-line bg-ivoryBrand p-4 sm:p-6">
                <span className="text-[10px] font-semibold uppercase tracking-luxe text-heritageGreen">{copy.placeholderLabel}</span>
                <div>
                  <span className="block font-display text-5xl font-light text-antiqueGold sm:text-6xl">{slot}</span>
                  <p className="mt-2 text-xs leading-5 text-heritageGreen">{copy.popularDescription}</p>
                </div>
              </div>
            ))}
          </div>
          <Link href={`/${locale}/catalog`} className="line-link mt-8 inline-flex min-h-11 items-center gap-2">
            {copy.catalogCta}<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="container-site grid gap-8 py-16 sm:py-20 lg:grid-cols-[0.75fr_1.25fr] lg:items-center lg:gap-16 lg:py-28" aria-labelledby="brand-new-title">
        <div>
          <p className="section-kicker">{copy.placeholderLabel}</p>
          <h2 id="brand-new-title" className="editorial-title mt-5 text-4xl sm:text-5xl">{copy.newTitle}</h2>
        </div>
        <div className="border-l-2 border-antiqueGold bg-warmSand/70 px-5 py-6 sm:px-8 sm:py-8">
          <p className="max-w-2xl text-base leading-7 text-deepEmerald sm:text-lg">{copy.newDescription}</p>
          <Link href={`/${locale}/catalog?sort=newest`} className="line-link mt-6 inline-flex min-h-11 items-center gap-2">
            {copy.catalogCta}<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="bg-deepEmerald text-cream" aria-labelledby="brand-heritage-title">
        <div className="container-site grid gap-8 py-16 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:items-end lg:gap-16 lg:py-28">
          <p className="text-[10px] font-semibold uppercase tracking-luxe text-champagne">{copy.heritageEyebrow}</p>
          <div>
            <h2 id="brand-heritage-title" className="max-w-4xl font-display text-4xl font-light leading-tight text-cream sm:text-5xl lg:text-6xl">{copy.heritageTitle}</h2>
            <p className="mt-6 max-w-2xl text-sm leading-7 text-cream/80 sm:text-base">{copy.heritageDescription}</p>
          </div>
        </div>
      </section>

      <section className="container-site py-16 sm:py-20 lg:py-28" aria-labelledby="brand-video-title">
        <div className="grid gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:items-center lg:gap-16">
          <div>
            <p className="section-kicker">{copy.placeholderLabel}</p>
            <h2 id="brand-video-title" className="editorial-title mt-5 text-4xl sm:text-5xl">{copy.videoTitle}</h2>
            <p className="mt-5 max-w-lg text-sm leading-7 text-heritageGreen">{copy.videoDescription}</p>
          </div>
          <div className="brand-woven-pattern flex aspect-video min-h-48 items-center justify-center border border-heritageGreen/20 bg-warmSand" role="img" aria-label={copy.videoPlaceholder}>
            <div className="flex flex-col items-center gap-4 text-center text-heritageGreen">
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-antiqueGold bg-ivoryBrand text-deepEmerald">
                <Play className="ml-1 h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-luxe">{copy.videoPlaceholder}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-warmSand/60 py-16 sm:py-20" aria-labelledby="brand-about-title">
        <div className="container-site grid gap-8 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="max-w-3xl">
            <p className="section-kicker">{copy.aboutEyebrow}</p>
            <h2 id="brand-about-title" className="editorial-title mt-5 text-4xl sm:text-5xl">{copy.aboutTitle}</h2>
            <p className="mt-5 text-sm leading-7 text-heritageGreen sm:text-base">{copy.aboutDescription}</p>
          </div>
          <Link href={`/${locale}/about`} className="line-link inline-flex min-h-11 items-center gap-2">{copy.aboutCta}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </div>
      </section>

      <section className="container-site grid gap-6 py-16 sm:grid-cols-[1fr_auto] sm:items-center sm:py-20" aria-labelledby="brand-contact-title">
        <div>
          <p className="section-kicker">{copy.contactEyebrow}</p>
          <h2 id="brand-contact-title" className="editorial-title mt-4 text-3xl sm:text-4xl">{copy.contactTitle}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-heritageGreen">{copy.contactDescription}</p>
        </div>
        <a href={brandConfig.social.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-3 border border-deepEmerald px-5 text-sm font-semibold text-deepEmerald transition-colors hover:bg-deepEmerald hover:text-cream focus-visible:outline-deepEmerald">
          <Instagram className="h-4 w-4" aria-hidden="true" />{copy.instagramLabel}<ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </section>
    </>
  );
}
