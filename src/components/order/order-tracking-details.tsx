"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n/config";
import { formatPrice } from "@/lib/utils";
import type { OrderStatus } from "@/types";
import type { TrackedOrder, TrackedOrderHistoryEvent } from "@/lib/db/repository";

interface TrackingResponse {
  order: TrackedOrder | null;
  history: TrackedOrderHistoryEvent[];
}

interface Labels {
  summary: string;
  total: string;
  history: string;
  note: string;
  error: string;
}

export function OrderTrackingDetails({
  locale,
  statusLabels,
  labels,
}: {
  locale: Locale;
  statusLabels: Record<OrderStatus, string>;
  labels: Labels;
}) {
  const [result, setResult] = useState<TrackingResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch("/api/order/track", {
          cache: "no-store",
          credentials: "same-origin",
          headers: { accept: "application/json" },
        });
        if (!response.ok) throw new Error("tracking_unavailable");
        const payload = (await response.json()) as TrackingResponse;
        if (active) {
          setResult(payload);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    }

    const refresh = () => void load();
    void load();
    window.addEventListener("order-access-granted", refresh);
    return () => {
      active = false;
      window.removeEventListener("order-access-granted", refresh);
    };
  }, []);

  if (!result?.order) {
    return failed ? (
      <p className="mt-8 border-l-2 border-chocolate bg-pistachio/40 px-4 py-3 text-[13px] text-chocolate" role="alert">
        {labels.error}
      </p>
    ) : null;
  }

  const { order, history } = result;

  return (
    <div className="surface-card relative mt-10 p-6 sm:p-8">
      <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-5">
        <div>
          <p className="eyebrow">#{order.order_number}</p>
          <p className="mt-2 text-[12px] text-chocolate">
            {new Date(order.created_at).toLocaleString(locale === "uz" ? "uz-UZ" : "ru-RU", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </div>
        <span className="border border-bronze/40 px-3 py-1.5 text-[12px] font-medium text-chocolate">
          {statusLabels[order.order_status] ?? order.order_status}
        </span>
      </div>

      <h2 className="field-label mt-7">{labels.summary}</h2>
      <ul className="mt-4 divide-y divide-line border-t border-line">
        {order.items.map((item) => (
          <li key={item.id} className="flex justify-between gap-3 py-3 text-[13px]">
            <span className="min-w-0 text-chocolate">
              <span className="block break-words text-espresso">{item.product_name_snapshot}</span>
              {item.size_snapshot} / {item.color_snapshot} × {item.quantity}
            </span>
            <span className="shrink-0 tabular-nums text-espresso">{formatPrice(item.line_total_uzs, locale)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-baseline justify-between border-t border-line pt-5">
        <span className="text-[11px] font-semibold uppercase tracking-luxe text-chocolate">{labels.total}</span>
        <span className="font-display text-2xl tabular-nums text-espresso">{formatPrice(order.total_uzs, locale)}</span>
      </div>

      <h2 className="field-label mt-9">{labels.history}</h2>
      <ol className="mt-4 space-y-4 border-l border-line pl-5">
        {history.map((event) => (
          <li key={event.id} className="relative">
            <span className="absolute -left-[23px] top-1.5 h-2 w-2 rounded-full border border-bronze bg-cream" aria-hidden />
            <p className="text-[13px] text-espresso">
              {statusLabels[event.to_status as OrderStatus] ?? event.to_status}
            </p>
            <p className="mt-0.5 text-[11px] text-chocolate">
              {new Date(event.created_at).toLocaleString(locale === "uz" ? "uz-UZ" : "ru-RU", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </li>
        ))}
      </ol>
      <p className="mt-8 border-t border-line pt-5 text-[11px] leading-relaxed text-chocolate">{labels.note}</p>
    </div>
  );
}
