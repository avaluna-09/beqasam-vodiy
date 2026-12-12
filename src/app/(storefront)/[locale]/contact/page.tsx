import type { Metadata } from "next";
import { Instagram, MapPin, Phone, Clock } from "lucide-react";
import { getDictionary } from "@/lib/i18n";
import { defaultLocale, isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";
import { brandConfig, getBrandContent } from "@/lib/brand/config";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : defaultLocale);
  return { title: dict.info.contactTitle, alternates: { canonical: `/${locale}/contact` } };
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const dict = await getDictionary(l);
  const copy = getBrandContent(l);

  const rows = [
    {
      icon: Phone,
      label: dict.info.contactPhone,
      value: brandConfig.contacts.phone,
      href: brandConfig.contacts.phone ? `tel:${brandConfig.contacts.phone.replace(/[^\d+]/g, "")}` : undefined,
    },
    {
      icon: Instagram,
      label: dict.info.contactInstagram,
      value: brandConfig.social.instagram.replace(/^https?:\/\//, ""),
      href: brandConfig.social.instagram,
    },
    { icon: MapPin, label: dict.info.contactAddress, value: brandConfig.contacts.address },
    { icon: Clock, label: dict.info.contactHours, value: brandConfig.contacts.workingHours },
  ];

  return (
    <InfoLayout eyebrow={copy.contactEyebrow} title={copy.contactTitle} lead={copy.contactDescription}>
      <ul className="divide-y divide-line border-y border-line">
        {rows.map((row) => (
          <li key={row.label} className="flex items-start gap-4 py-5 first:pt-0 last:pb-0">
            <row.icon className="mt-1 h-[18px] w-[18px] shrink-0 text-bronze" strokeWidth={1.5} aria-hidden />
            <div className="min-w-0">
              <p className="eyebrow">{row.label}</p>
              {row.value ? (
                row.href ? (
                  <a
                    href={row.href}
                    target={row.href.startsWith("http") ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    className="mt-2 inline-block max-w-full break-words border-b border-transparent text-[15px] text-chocolate transition-all duration-300 ease-silk hover:border-chocolate hover:text-chocolate"
                  >
                    {row.value}
                  </a>
                ) : (
                  <p className="mt-2 break-words text-[15px] text-chocolate">{row.value}</p>
                )
              ) : (
                <p className="mt-2 text-[14px] text-chocolate">{dict.info.contactTbd}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </InfoLayout>
  );
}
