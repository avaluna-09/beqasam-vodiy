"use client";

import { useEffect, useRef } from "react";
import { useCustomerLists } from "@/components/customer/customer-lists-context";

/**
 * Mounted only on a product page. A catalog card render never tracks a view,
 * and history is cleared only by the explicit button in the header drawer.
 */
export function ProductViewTracker({ productId }: { productId: string }) {
  const { trackView } = useCustomerLists();
  const tracked = useRef<string | null>(null);

  useEffect(() => {
    if (tracked.current === productId) return;
    tracked.current = productId;
    void trackView(productId);
  }, [productId, trackView]);

  return null;
}
