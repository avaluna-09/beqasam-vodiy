"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-context";
import type { Locale } from "@/lib/i18n/config";
import { MAX_CART_QUANTITY, type CartSnapshot } from "@/lib/cart/stock";

export type StockCheckStatus = "idle" | "checking" | "done" | "error";

/**
 * Keeps the cart in sync with server-confirmed prices and stock. Used by both
 * the cart and checkout pages so both surfaces enforce the same limits.
 *
 * The check runs once per mount (and on explicit retry). Quantity edits are
 * already clamped locally by CartContext, so re-validating after every click
 * would only overwrite the "quantity adjusted" notice with an empty result.
 */
export function useCartStockSync(locale: Locale) {
  const { items, hydrated, applySnapshots } = useCart();
  // Only distinguish "cart has lines" from "cart is empty": a local clamp
  // must not trigger a second round trip.
  const checkKey = items.length > 0 ? "filled" : "empty";
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const lastChecked = useRef<string | null>(null);
  const [status, setStatus] = useState<StockCheckStatus>("idle");
  const [result, setResult] = useState({ removed: 0, limited: 0 });
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    lastChecked.current = null;
    setResult({ removed: 0, limited: 0 });
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (checkKey === "empty") {
      lastChecked.current = null;
      setStatus("done");
      return;
    }
    if (lastChecked.current === checkKey) return;
    lastChecked.current = checkKey;

    let cancelled = false;
    setStatus("checking");
    fetch("/api/cart/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: itemsRef.current.map((item) => ({
          variantId: item.variantId,
          quantity: Math.min(MAX_CART_QUANTITY, Math.max(1, item.quantity)),
        })),
      }),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { results?: CartSnapshot[] } | null) => {
        if (cancelled) return;
        if (!data?.results) throw new Error("invalid cart validation response");
        setResult(applySnapshots(data.results, locale));
        setStatus("done");
      })
      .catch(() => {
        if (cancelled) return;
        // Allow a retry once the network/server recovers.
        lastChecked.current = null;
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, checkKey, locale, applySnapshots, attempt]);

  return { status, result, retry };
}
