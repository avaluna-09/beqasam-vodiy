import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@/styles/globals.css";
import { fontDisplay, fontSans } from "@/lib/fonts";
import { isLocale, locales, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n";
import { getStore } from "@/lib/db";
import { CartProvider } from "@/components/cart/cart-context";
import { CustomerListsProvider } from "@/components/customer/customer-lists-context";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { ChatWidget } from "@/components/chat/chat-widget";
import { cn } from "@/lib/utils";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const dict = await getDictionary(isLocale(locale) ? locale : "ru");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return {
    metadataBase: new URL(siteUrl),
    title: { default: dict.meta.title, template: "%s — CLOTHES" },
    description: dict.meta.description,
    alternates: {
      canonical: `/${locale}`,
      languages: { ru: "/ru", uz: "/uz" },
    },
    openGraph: {
      type: "website",
      siteName: "CLOTHES",
      title: dict.meta.title,
      description: dict.meta.description,
      locale: locale === "uz" ? "uz_UZ" : "ru_RU",
    },
  };
}

export default async function StorefrontLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const typedLocale: Locale = locale;
  const dict = await getDictionary(typedLocale);
  const store = getStore();
  const settings = await store.getSettings();

  return (
    <html lang={locale} className={cn(fontSans.variable, fontDisplay.variable)}>
      <body className="flex min-h-dvh flex-col bg-cream text-espresso">
        <CartProvider>
          <CustomerListsProvider>
            <Header locale={typedLocale} dict={dict} settings={settings} demoMode={store.mode === "demo"} />
            <main className="flex-1">{children}</main>
            <Footer locale={typedLocale} dict={dict} settings={settings} demoMode={store.mode === "demo"} />
            <ChatWidget locale={typedLocale} dict={dict} />
          </CustomerListsProvider>
        </CartProvider>
      </body>
    </html>
  );
}