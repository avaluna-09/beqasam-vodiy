"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Heart, Menu, MessageCircle, Search, ShoppingBag, Trash2, X } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import type { StoreSettings } from "@/types";
import { cn, formatPrice } from "@/lib/utils";
import { useCart } from "@/components/cart/cart-context";
import { useCustomerLists } from "@/components/customer/customer-lists-context";
import { broadcastFavoritesDrawer } from "@/lib/customer/ui-events";
import { useFocusTrap } from "@/lib/a11y/use-focus-trap";

function stripLocale(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] === "ru" || segments[0] === "uz") segments.shift();
  return "/" + segments.join("/");
}

export function Header({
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
  const pathname = usePathname();
  const router = useRouter();
  const { count, hydrated } = useCart();
  const { favorites, recent, loading, error, removeFavorite, clearRecent, refresh } = useCustomerLists();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLDivElement>(null);
  const favoritesRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Read the query string after mount. useSearchParams() would force this
  // whole header into a client-only Suspense boundary, which makes React
  // hydrate the cart badge with localStorage values and raises error #418.
  const [qs, setQs] = useState("");

  useEffect(() => {
    setQs(typeof window === "undefined" ? "" : window.location.search.slice(1));
  }, [pathname]);

  const base = stripLocale(pathname);
  const switchHref = (target: Locale) => `/${target}${base === "/" ? "" : base}${qs ? `?${qs}` : ""}`;

  const navLinks = [
    { href: `/${locale}/women`, label: dict.nav.women, active: base === "/women" },
    { href: `/${locale}/men`, label: dict.nav.men, active: base === "/men" },
    { href: `/${locale}/catalog?sort=newest`, label: dict.nav.newArrivals, active: false },
    { href: `/${locale}/catalog`, label: dict.nav.catalog, active: base === "/catalog" },
  ];

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
    setFavoritesOpen(false);
  }, [pathname]);

  // The floating chat button belongs to a separate globally mounted widget.
  // Tell it to step aside while this drawer owns the screen, and restore it
  // through every close path (cross, Escape, backdrop, navigation).
  useEffect(() => {
    broadcastFavoritesDrawer(favoritesOpen);
    if (!favoritesOpen) return;
    return () => broadcastFavoritesDrawer(false);
  }, [favoritesOpen]);

  const closeOverlays = () => {
    setMenuOpen(false);
    setSearchOpen(false);
    setFavoritesOpen(false);
  };
  useFocusTrap(searchOpen, searchRef, closeOverlays);
  useFocusTrap(favoritesOpen, favoritesRef, closeOverlays);
  useFocusTrap(menuOpen, menuRef, closeOverlays);

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const q = query.trim();
    setSearchOpen(false);
    router.push(q ? `/${locale}/catalog?search=${encodeURIComponent(q)}` : `/${locale}/catalog`);
  }

  function openChat() {
    setMenuOpen(false);
    window.dispatchEvent(new CustomEvent("clothes:open-chat"));
  }

  const announcement = locale === "uz" ? settings.announcement_uz : settings.announcement_ru;

  return (
    <>
      {settings.announcement_enabled && announcement && (
        <div className="border-b border-line bg-cream px-4 py-2 text-center text-[10px] font-medium uppercase tracking-luxe text-chocolate">
          {announcement}
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur-xl">
        <div className="container-site flex h-16 items-center justify-between gap-2 sm:gap-4 md:h-[84px]">
          <button
            type="button"
            className="-ml-1 flex h-10 w-10 items-center justify-center text-chocolate sm:-ml-2 sm:h-11 sm:w-11 md:hidden"
            onClick={() => setMenuOpen(true)}
            aria-label={dict.nav.openMenu}
            aria-expanded={menuOpen}
          >
            <Menu className="h-5 w-5" aria-hidden strokeWidth={1.4} />
          </button>

          <Link
            href={`/${locale}`}
            className="font-display text-[18px] font-medium uppercase leading-none tracking-[0.24em] text-chocolate transition-colors duration-500 hover:text-bronze sm:text-[21px] sm:tracking-[0.36em] md:text-[27px] md:tracking-[0.42em]"
          >
            Clothes
          </Link>

          <nav className="hidden items-center gap-9 lg:flex" aria-label="Main">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className={cn(
                  "relative py-2 text-[10px] font-semibold uppercase tracking-luxe transition-colors duration-500",
                  link.active
                    ? "text-chocolate after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:bg-bronze"
                    : "text-muted hover:text-chocolate"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-0 sm:gap-0.5 md:gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-10 w-9 items-center justify-center text-chocolate transition-colors hover:text-bronze sm:h-11 sm:w-10"
              aria-label={dict.nav.search}
            >
              <Search className="h-[18px] w-[18px]" aria-hidden strokeWidth={1.4} />
            </button>

            <button
              type="button"
              onClick={() => setFavoritesOpen(true)}
              className="relative flex h-10 w-9 items-center justify-center text-chocolate transition-colors hover:text-bronze sm:h-11 sm:w-10"
              aria-label={`${dict.favorites.title}${favorites.length > 0 ? ` (${favorites.length})` : ""}`}
            >
              <Heart className="h-[18px] w-[18px]" aria-hidden strokeWidth={1.4} />
              {favorites.length > 0 && (
                <span className="absolute right-0 top-1.5 h-1.5 w-1.5 rounded-full bg-chocolate" aria-hidden />
              )}
            </button>

            <button
              type="button"
              onClick={openChat}
              className="hidden h-11 w-10 items-center justify-center text-chocolate transition-colors hover:text-bronze md:flex"
              aria-label={dict.chat.title}
            >
              <MessageCircle className="h-[18px] w-[18px]" aria-hidden strokeWidth={1.4} />
            </button>

            <div className="hidden items-center text-[10px] font-semibold tracking-wideish xl:flex" aria-label={dict.nav.language}>
              <Link
                href={switchHref("ru")}
                className={cn("px-1.5 py-2 transition-colors", locale === "ru" ? "text-chocolate" : "text-muted hover:text-chocolate")}
                hrefLang="ru"
              >
                RU
              </Link>
              <span className="text-line" aria-hidden>/</span>
              <Link
                href={switchHref("uz")}
                className={cn("px-1.5 py-2 transition-colors", locale === "uz" ? "text-chocolate" : "text-muted hover:text-chocolate")}
                hrefLang="uz"
              >
                UZ
              </Link>
            </div>

            <Link
              href={`/${locale}/cart`}
              className="relative flex h-10 w-9 items-center justify-center text-chocolate transition-colors hover:text-bronze sm:h-11 sm:w-10"
              aria-label={`${dict.nav.cart}${hydrated && count > 0 ? ` (${count})` : ""}`}
            >
              <ShoppingBag className="h-[19px] w-[19px]" aria-hidden strokeWidth={1.4} />
              {hydrated && count > 0 && (
                <span className="absolute right-0 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-chocolate px-1 text-[9px] font-bold text-cream">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>
          </div>
        </div>

        {demoMode && (
          <div className="border-t border-line bg-pistachio/40 px-4 py-1.5 text-center text-[9px] leading-relaxed tracking-wide text-chocolate">
            {dict.demoBanner}
          </div>
        )}
      </header>

      {/* Search overlay */}
      {searchOpen && (
        <div ref={searchRef} tabIndex={-1} className="fixed inset-0 z-50 bg-cream/95 backdrop-blur-xl animate-fade-in outline-none" role="dialog" aria-modal="true" aria-label={dict.nav.search}>
          <div className="container-site pt-24 md:pt-36">
            <div className="flex items-center justify-between border-b border-line pb-5">
              <p className="section-kicker">{dict.nav.search}</p>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="flex h-11 w-11 items-center justify-center text-chocolate hover:text-bronze"
                aria-label={dict.nav.close}
              >
                <X className="h-5 w-5" aria-hidden strokeWidth={1.4} />
              </button>
            </div>
            <form onSubmit={submitSearch} className="mt-8">
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={dict.nav.searchPlaceholder}
                className="w-full border-b border-espresso/20 bg-transparent pb-5 font-display text-4xl font-light text-chocolate placeholder:text-muted-dark focus:border-bronze focus:outline-none md:text-6xl"
                aria-label={dict.nav.searchPlaceholder}
              />
              <div className="mt-8">
                <button type="submit" className="btn-primary btn-md">
                  {dict.nav.search}
                  <Search className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Favorites + recently viewed drawer (server-backed lists) */}
      {favoritesOpen && (
        <div ref={favoritesRef} tabIndex={-1} className="fixed inset-0 z-50 outline-none" role="dialog" aria-modal="true" aria-label={dict.favorites.title}>
          <button
            type="button"
            className="absolute inset-0 bg-espresso/35 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setFavoritesOpen(false)}
            aria-label={dict.nav.close}
          />
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-cream shadow-luxe animate-slide-up">
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <div>
                <p className="eyebrow">CLOTHES</p>
                <h2 className="mt-1 font-display text-3xl font-light text-chocolate">{dict.favorites.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setFavoritesOpen(false)}
                className="flex h-10 w-10 items-center justify-center text-chocolate hover:text-bronze"
                aria-label={dict.nav.close}
              >
                <X className="h-5 w-5" aria-hidden strokeWidth={1.4} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6">
              <section aria-label={dict.favorites.title}>
                <h3 className="mt-6 text-[10px] font-semibold uppercase tracking-luxe text-chocolate">
                  {dict.favorites.title}
                </h3>
                {loading ? (
                  <p className="py-6 text-center text-[11px] uppercase tracking-luxe text-muted">
                    {dict.common.loading}
                  </p>
                ) : error ? (
                  <div className="mt-4 border-l-2 border-chocolate/50 bg-pistachio/40 px-4 py-3" role="alert">
                    <p className="text-[11px] leading-relaxed text-chocolate">{dict.favorites.loadError}</p>
                    <button type="button" onClick={() => void refresh()} className="line-link mt-2 text-[10px]">
                      {dict.common.retry}
                    </button>
                  </div>
                ) : favorites.length === 0 ? (
                  <p className="py-8 text-center font-display text-xl font-light text-muted">
                    {dict.favorites.empty}
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {favorites.map((item) => {
                      const itemName = locale === "uz" ? item.name_uz : item.name_ru;
                      return (
                        <li key={item.id} className="flex gap-4 py-5">
                          <Link href={`/${locale}/product/${item.slug}`} className="img-frame relative h-28 w-20 shrink-0 bg-pistachio/30">
                            {item.image ? (
                              <Image src={item.image} alt={itemName} fill sizes="80px" className="product-image" />
                            ) : null}
                          </Link>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <Link href={`/${locale}/product/${item.slug}`} className="text-[13px] leading-snug text-chocolate hover:text-bronze">
                              {itemName}
                            </Link>
                            <p className="mt-1 text-[12px] tabular-nums text-chocolate">{formatPrice(item.price, locale)}</p>
                            {!item.available && (
                              <p className="mt-0.5 text-[10px] uppercase tracking-luxe text-muted-dark">
                                {dict.product.outOfStock}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => void removeFavorite(item.id)}
                              className="mt-auto flex items-center gap-1.5 self-start text-[10px] uppercase tracking-luxe text-muted hover:text-bronze"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden strokeWidth={1.4} />
                              {dict.cart.remove}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="mt-8 border-t border-line pt-6" aria-label={dict.recent.title}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-luxe text-chocolate">
                    {dict.recent.title}
                  </h3>
                  {recent.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void clearRecent()}
                      className="text-[10px] uppercase tracking-luxe text-muted transition-colors hover:text-bronze"
                    >
                      {dict.recent.clear}
                    </button>
                  )}
                </div>
                {loading ? (
                  <p className="py-6 text-center text-[11px] uppercase tracking-luxe text-muted">
                    {dict.common.loading}
                  </p>
                ) : error ? (
                  <p className="mt-4 border-l-2 border-chocolate/50 bg-pistachio/40 px-4 py-3 text-[11px] leading-relaxed text-chocolate" role="alert">
                    {dict.recent.loadError}
                  </p>
                ) : recent.length === 0 ? (
                  <p className="py-6 text-[12px] leading-relaxed text-muted">{dict.recent.empty}</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {recent.map((item) => {
                      const itemName = locale === "uz" ? item.name_uz : item.name_ru;
                      return (
                        <li key={item.id} className="flex gap-3 py-4">
                          <Link href={`/${locale}/product/${item.slug}`} className="img-frame relative h-20 w-16 shrink-0 bg-pistachio/30">
                            {item.image ? (
                              <Image src={item.image} alt={itemName} fill sizes="64px" className="product-image" />
                            ) : null}
                          </Link>
                          <div className="flex min-w-0 flex-1 flex-col justify-center">
                            <Link href={`/${locale}/product/${item.slug}`} className="text-[12px] leading-snug text-chocolate hover:text-bronze">
                              {itemName}
                            </Link>
                            <p className="mt-1 text-[11px] tabular-nums text-muted-dark">{formatPrice(item.price, locale)}</p>
                            {!item.available && (
                              <p className="mt-0.5 text-[10px] uppercase tracking-luxe text-muted-dark">
                                {dict.product.outOfStock}
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <div className="border-t border-line p-6">
              <Link href={`/${locale}/catalog`} className="btn-outline btn-md w-full">
                {dict.cart.continueShopping}
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile menu */}
      {menuOpen && (
        <div ref={menuRef} tabIndex={-1} className="fixed inset-0 z-50 flex flex-col bg-cream animate-fade-in outline-none md:hidden" role="dialog" aria-modal="true" aria-label={dict.nav.menu}>
          <div className="container-site flex h-16 items-center justify-between border-b border-line">
            <span className="font-display text-xl font-medium uppercase tracking-[0.36em] text-chocolate">Clothes</span>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              className="flex h-11 w-11 items-center justify-center text-chocolate"
              aria-label={dict.nav.close}
            >
              <X className="h-5 w-5" aria-hidden strokeWidth={1.4} />
            </button>
          </div>
          <nav className="container-site flex flex-1 flex-col justify-center" aria-label="Mobile">
            {navLinks.map((link, index) => (
              <Link
                key={link.label}
                href={link.href}
                className="animate-fade-up border-b border-line py-5 font-display text-4xl font-light uppercase tracking-tight text-chocolate transition-colors hover:text-bronze"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-8 flex items-center gap-5 text-[11px] font-semibold tracking-luxe">
              <Link href={switchHref("ru")} className={cn("px-1 py-2", locale === "ru" ? "text-chocolate" : "text-muted")}>RU</Link>
              <span className="text-line" aria-hidden>/</span>
              <Link href={switchHref("uz")} className={cn("px-1 py-2", locale === "uz" ? "text-chocolate" : "text-muted")}>UZ</Link>
            </div>
          </nav>
          <div className="container-site flex items-center justify-between border-t border-line py-5">
            <button type="button" onClick={openChat} className="line-link">
              <MessageCircle className="h-3.5 w-3.5" aria-hidden strokeWidth={1.4} />
              {dict.chat.title}
            </button>
            <p className="text-[10px] uppercase tracking-luxe text-muted">{settings.tagline}</p>
          </div>
        </div>
      )}
    </>
  );
}
