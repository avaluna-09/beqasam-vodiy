"use client";

import { useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useFocusTrap } from "@/lib/a11y/use-focus-trap";
import { brandConfig } from "@/lib/brand/config";

export function Modal({
  open,
  onClose,
  title,
  children,
  closeLabel,
  labelledBy = "modal-title",
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  closeLabel: string;
  labelledBy?: string;
  wide?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef, onClose);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex animate-fade-in items-center justify-center bg-espresso/40 p-4 backdrop-blur-[2px]" role="presentation" onMouseDown={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onMouseDown={(e) => e.stopPropagation()}
        className={`modal-panel w-full border-t-2 border-t-champagne bg-cream p-7 text-espresso shadow-none outline-none [&::before]:!bg-none sm:p-8 ${wide ? "max-w-2xl" : "max-w-md"}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
          <div className="min-w-0">
            <p className="eyebrow">{brandConfig.name}</p>
            <h2 id={labelledBy} className="mt-2 font-display text-2xl font-light leading-tight text-chocolate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center border border-line bg-paper text-chocolate/90 transition-colors duration-300 hover:border-bronze hover:bg-pistachio/40 hover:text-chocolate"
            aria-label={closeLabel}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
