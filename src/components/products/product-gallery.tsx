"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import type { ProductImage } from "@/types";
import type { Locale } from "@/lib/i18n/config";
import { useFocusTrap } from "@/lib/a11y/use-focus-trap";
import { cn } from "@/lib/utils";

export function ProductGallery({
  images,
  locale,
  zoomHint,
  closeLabel,
  previousLabel,
  nextLabel,
  demoLabel,
}: {
  images: ProductImage[];
  locale: Locale;
  zoomHint: string;
  closeLabel: string;
  previousLabel: string;
  nextLabel: string;
  demoLabel?: string;
}) {
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const current = images[index];
  useFocusTrap(zoomed, lightboxRef, () => setZoomed(false));

  const prev = useCallback(() => setIndex((i) => (i - 1 + images.length) % images.length), [images.length]);
  const next = useCallback(() => setIndex((i) => (i + 1) % images.length), [images.length]);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomed, prev, next]);

  if (!current) {
    return <div className="skeleton aspect-[3/4] w-full" />;
  }

  const imageAlt = locale === "uz" ? current.alt_uz : current.alt_ru;
  const alt = demoLabel ? `${demoLabel}: ${imageAlt}` : imageAlt;

  return (
    <div>
      <button
        type="button"
        onClick={() => setZoomed(true)}
        className="img-frame group relative block aspect-[3/4] w-full cursor-zoom-in border border-line bg-pistachio/30"
        aria-label={zoomHint}
      >
        <Image
          src={current.url}
          alt={alt}
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="product-image object-cover"
        />
        {demoLabel && (
          <span className="pointer-events-none absolute left-3 top-3 z-10 max-w-[calc(100%-1.5rem)] bg-burgundy px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wideish text-cream shadow-sm">
            {demoLabel}
          </span>
        )}
        <span className="absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center border border-line bg-cream text-chocolate opacity-0 backdrop-blur-sm transition-all duration-500 ease-silk group-hover:opacity-100 group-focus-visible:opacity-100">
          <ZoomIn className="h-4 w-4" aria-hidden />
        </span>
      </button>

      {images.length > 1 && (
        <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`${locale === "uz" ? img.alt_uz : img.alt_ru} (${i + 1})`}
              aria-current={i === index}
              className={cn(
                "img-frame relative h-24 w-[4.5rem] shrink-0 border transition-all duration-500 ease-silk",
                i === index ? "border-chocolate ring-1 ring-chocolate/25" : "border-line hover:border-bronze"
              )}
            >
              <Image
                src={img.url}
                alt=""
                fill
                sizes="72px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {zoomed && (
        <div
          ref={lightboxRef}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/90 backdrop-blur-sm animate-fade-in outline-none"
          role="dialog"
          aria-modal="true"
          aria-label={alt}
        >
          <button
            type="button"
            className="absolute inset-0 cursor-zoom-out"
            onClick={() => setZoomed(false)}
            aria-label={zoomHint}
          />
          <div className="relative h-[86svh] w-[92vw] max-w-3xl">
            <Image src={current.url} alt={alt} fill sizes="92vw" className="object-contain" />
          </div>
          {demoLabel && (
            <span className="absolute left-4 top-4 max-w-[calc(100%-2rem)] bg-burgundy px-3 py-2 text-[10px] font-semibold uppercase tracking-wideish text-cream shadow-sm sm:left-8 sm:top-8">
              {demoLabel}
            </span>
          )}
          {images.length > 1 && (
            <span
              className="absolute bottom-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold uppercase tracking-luxe text-champagne"
              aria-hidden
            >
              {String(index + 1).padStart(2, "0")} / {String(images.length).padStart(2, "0")}
            </span>
          )}
          <button
            type="button"
            onClick={() => setZoomed(false)}
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center border border-champagne/40 bg-cream text-chocolate transition-all duration-300 ease-silk hover:bg-chocolate hover:text-cream sm:right-8 sm:top-8"
            aria-label={closeLabel}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={prev}
                className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-champagne/40 bg-cream text-chocolate transition-all duration-300 ease-silk hover:bg-chocolate hover:text-cream sm:left-8"
                aria-label={previousLabel}
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={next}
                className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-champagne/40 bg-cream text-chocolate transition-all duration-300 ease-silk hover:bg-chocolate hover:text-cream sm:right-8"
                aria-label={nextLabel}
              >
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
