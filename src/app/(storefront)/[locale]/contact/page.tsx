import type { Metadata } from "next";
import { Instagram, MapPin, Phone, Send, Clock } from "lucide-react";
import { getStore } from "@/lib/db";
import { getDictionary } from "@/lib/i18n";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { InfoLayout } from "@/components/storefront/info-layout";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : "ru");
  return { title: dict.info.contactTitle, alternates: { canonical: `/${locale}/contact` } };
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const l: Locale = isLocale(locale) ? locale : "ru";
  const dict = await getDictionary(l);
  const settings = await getStore().getSettings();

  const rows = [
    {
      icon: Phone,
      label: dict.info.contactPhone,
      value: settings.contact_phone,
      href: settings.contact_phone ? `tel:${settings.contact_phone.replace(/[^\d+]/g, "")}` : undefined,
    },
    {
      icon: Send,
      label: dict.info.contactTelegram,
      value: settings.telegram_url ? settings.telegram_url.replace(/^https?:\/\//, "") : "",
      href: settings.telegram_url || undefined,
    },
    {
      icon: Instagram,
      label: dict.info.contactInstagram,
      value: settings.instagram_url ? settings.instagram_url.replace(/^https?:\/\//, "") : "",
      href: settings.instagram_url || undefined,
    },
    { icon: MapPin, label: dict.info.contactAddress, value: settings.business_address },
    { icon: Clock, label: dict.info.contactHours, value: settings.working_hours },
  ];

  return (
    <InfoLayout eyebrow="CLOTHES" title={dict.info.contactTitle} lead={dict.info.contactLead}>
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
