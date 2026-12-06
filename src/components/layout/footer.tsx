import Link from "next/link";
import { Instagram, Send } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import type { StoreSettings } from "@/types";

export function Footer({
  locale,
  dict,
  settings,
  demoMode,
}: {
  locale: Locale;
  dict: Dictionary;
  settings: StoreSettings;
  demoMode: boolean;
}) {
  const year = new Date().getFullYear();
  const shopLinks = [
    { href: `/${locale}/women`, label: dict.nav.women },
    { href: `/${locale}/men`, label: dict.nav.men },
    { href: `/${locale}/catalog?sort=newest`, label: dict.nav.newArrivals },
    { href: `/${locale}/catalog`, label: dict.nav.catalog },
  ];
  const infoLinks = [
    { href: `/${locale}/about`, label: dict.footer.about },
    { href: `/${locale}/delivery`, label: dict.footer.delivery },
    { href: `/${locale}/returns`, label: dict.footer.returns },
    { href: `/${locale}/contact`, label: dict.footer.contact },
    { href: `/${locale}/privacy`, label: dict.footer.privacy },
    { href: `/${locale}/terms`, label: dict.footer.terms },
  ];

  return (
    <footer className="on-dark mt-24 bg-espresso text-cream">
      <div className="h-px w-full bg-champagne/50" aria-hidden />

      <div className="container-site border-b border-bronze/40 py-16 md:py-20">
        <Link href={`/${locale}`} className="block font-display text-[13vw] font-light uppercase leading-[0.8] tracking-[-0.04em] text-cream sm:text-8xl lg:text-[132px]">
          Clothes
        </Link>
        <div className="mt-8 flex flex-col gap-4 border-t border-bronze/40 pt-6 md:flex-row md:items-end md:justify-between">
          <p className="max-w-md text-[12px] uppercase tracking-luxe text-champagne">{settings.tagline}</p>
          <p className="font-display text-xl italic text-cream/75">Contemporary fashion. Timeless elegance.</p>
        </div>
      </div>

      <div className="container-site grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="eyebrow text-champagne">CLOTHES</p>
          <p className="mt-5 max-w-xs text-[13px] leading-relaxed text-cream/70">
            {locale === "uz"
              ? "Ayollar va erkaklar kiyimi. Oʻzbekiston boʻylab yetkazib berish."
              : "Женская и мужская одежда. Доставка по Узбекистану."}
          </p>
          <div className="mt-7 flex items-center gap-3">
            {settings.instagram_url ? (
              <a
                href={settings.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={dict.footer.instagram}
                className="flex h-10 w-10 items-center justify-center border border-champagne/40 text-cream/70 transition-colors hover:border-champagne hover:text-champagne"
              >
                <Instagram className="h-4 w-4" aria-hidden strokeWidth={1.4} />
              </a>
            ) : null}
            {settings.telegram_url ? (
              <a
                href={settings.telegram_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={dict.footer.telegram}
                className="flex h-10 w-10 items-center justify-center border border-champagne/40 text-cream/70 transition-colors hover:border-champagne hover:text-champagne"
              >
                <Send className="h-4 w-4" aria-hidden strokeWidth={1.4} />
              </a>
            ) : null}
          </div>
        </div>

        <nav aria-label={dict.footer.shop}>
          <p className="eyebrow text-champagne">{dict.footer.shop}</p>
          <ul className="mt-6 space-y-3.5">
            {shopLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-[13px] text-cream/70 transition-colors hover:text-champagne">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={dict.footer.info}>
          <p className="eyebrow text-champagne">{dict.footer.info}</p>
          <ul className="mt-6 space-y-3.5">
            {infoLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-[13px] text-cream/70 transition-colors hover:text-champagne">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="eyebrow text-champagne">{dict.footer.contacts}</p>
          <ul className="mt-6 space-y-4 text-[13px] text-cream/70">
            <li>
              <span className="mb-1 block text-[10px] uppercase tracking-luxe text-cream/40">{dict.footer.phone}</span>
              {settings.contact_phone ? (
                <a href={`tel:${settings.contact_phone.replace(/[^\d+]/g, "")}`} className="transition-colors hover:text-champagne">
                  {settings.contact_phone}
                </a>
              ) : (
                <span>{dict.info.contactTbd}</span>
              )}
            </li>
            <li>
              <span className="mb-1 block text-[10px] uppercase tracking-luxe text-cream/40">{dict.footer.address}</span>
              <span>{settings.business_address || dict.info.contactTbd}</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-bronze/40">
        <div className="container-site flex flex-col items-center justify-between gap-3 py-6 text-[10px] tracking-wide text-cream/50 sm:flex-row">
          <p>© {year} CLOTHES. {dict.footer.rights}</p>
          {demoMode && <p>{dict.footer.demoNote}</p>}
        </div>
      </div>
    </footer>
  );
}
