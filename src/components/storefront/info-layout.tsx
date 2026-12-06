import type { ReactNode } from "react";
import { Reveal } from "@/components/ui/reveal";
import { cn } from "@/lib/utils";

export function InfoLayout({
  eyebrow,
  title,
  lead,
  children,
  draft,
}: {
  eyebrow: string;
  title: string;
  lead?: string;
  children: ReactNode;
  draft?: string;
}) {
  return (
    <div className="container-site pb-24 pt-14 sm:pt-20">
      <Reveal>
        <div className="flex items-center gap-4">
          <span className="h-px w-10 bg-bronze" aria-hidden />
          <p className="eyebrow">{eyebrow}</p>
        </div>
        <h1 className="editorial-title mt-7 max-w-[16ch] text-[clamp(2.75rem,8vw,5.25rem)] uppercase text-chocolate sm:max-w-[20ch]">
          {title}
        </h1>
        <div className="luxe-divider mt-10" aria-hidden />
      </Reveal>

      <div className={cn("mt-10", lead && "lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:gap-14 xl:gap-24")}>
        {lead && (
          <Reveal delay={80}>
            <div className="on-dark bg-espresso p-8 sm:p-12">
              <span className="block h-px w-12 bg-champagne" aria-hidden />
              <p className="mt-7 font-display text-[clamp(1.35rem,2.6vw,1.85rem)] font-light leading-snug text-cream">
                {lead}
              </p>
            </div>
          </Reveal>
        )}

        <Reveal delay={lead ? 140 : 80}>
          {draft && (
            <p className="mb-8 border-l-2 border-chocolate/50 bg-pistachio/40 px-5 py-4 text-[12px] leading-relaxed text-chocolate">
              {draft}
            </p>
          )}
          <div className="max-w-2xl border-t border-line pt-8 text-[15px] leading-[1.85] text-chocolate [&>p+p]:mt-7 [&>p+p]:border-t [&>p+p]:border-line [&>p+p]:pt-7">
            {children}
          </div>
        </Reveal>
      </div>
    </div>
  );
}
