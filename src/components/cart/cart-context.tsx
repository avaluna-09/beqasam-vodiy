"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Locale } from "@/lib/i18n/config";
import {
  MAX_CART_QUANTITY,
  applyCartSnapshots,
  clampCartQuantity,
  mergeKnownStock,
  normalizedStock,
  type CartSnapshot,
} from "@/lib/cart/stock";
import type { CartItem } from "@/types";

const STORAGE_KEY = "clothes-cart-v1";
const EMPTY: CartItem[] = [];

interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  hydrated: boolean;
  addItem: (item: CartItem) => void;
  removeItem: (variantId: string) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  /** Apply server-confirmed prices/stock; returns how many lines changed. */
  applySnapshots: (
    snapshots: CartSnapshot[],
    locale: Locale
  ) => { removed: number; limited: number };
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

// Cache the client snapshot so useSyncExternalStore gets a referentially
// stable value between notifications (otherwise React re-renders forever).
let cached: CartItem[] | null = null;
const listeners = new Set<() => void>();

function readStorage(): CartItem[] {
  if (typeof window === "undefined") return EMPTY;
  if (cached !== null) return cached;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return (cached = EMPTY);
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return (cached = EMPTY);
    cached = parsed
      .filter(
        (i: CartItem) =>
          i && typeof i.variantId === "string" && typeof i.quantity === "number" && i.quantity > 0
      )
      .map((item: CartItem) => ({
        ...item,
        quantity: Math.min(MAX_CART_QUANTITY, Math.floor(item.quantity)),
        stock: item.stock === undefined ? undefined : normalizedStock(item.stock),
      }));
    return cached;
  } catch {
    return (cached = EMPTY);
  }
}

function writeStorage(next: CartItem[]) {
  cached = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage full/blocked — cart stays in memory
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cached = null;
    listeners.forEach((cb) => cb());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getServerItems(): CartItem[] {
  return EMPTY;
}

function getClientHydrated(): boolean {
  return true;
}

function getServerHydrated(): boolean {
  return false;
}

export function CartProvider({ children }: { children: ReactNode }) {
  // useSyncExternalStore is the React-sanctioned way to read browser-only
  // state during hydration: getServerSnapshot is used for the SSR markup,
  // getSnapshot only after hydration completes. This prevents the #418
  // hydration mismatch that a plain useState + useEffect pattern caused
  // once a cart item existed in localStorage.
  const items = useSyncExternalStore(subscribe, readStorage, getServerItems);
  const hydrated = useSyncExternalStore(subscribe, getClientHydrated, getServerHydrated);

  const addItem = useCallback((item: CartItem) => {
    const current = readStorage();
    const existing = current.find((i) => i.variantId === item.variantId);
    // The most conservative known stock wins: a stale product page must never
    // raise the limit confirmed by /api/cart/validate.
    const stock = mergeKnownStock(existing?.stock, item.stock);
    const requested = (existing?.quantity ?? 0) + item.quantity;
    const quantity = clampCartQuantity(requested, stock, existing?.quantity ?? 0);
    if (quantity < 1) return;

    const nextItem: CartItem = { ...item, stock, quantity };
    writeStorage(
      existing
        ? current.map((i) => (i.variantId === item.variantId ? nextItem : i))
        : [...current, nextItem]
    );
  }, []);

  const removeItem = useCallback((variantId: string) => {
    writeStorage(readStorage().filter((i) => i.variantId !== variantId));
  }, []);

  const setQuantity = useCallback((variantId: string, quantity: number) => {
    const current = readStorage();
    const item = current.find((i) => i.variantId === variantId);
    if (!item) return;
    const nextQuantity = clampCartQuantity(quantity, item.stock, item.quantity);
    if (nextQuantity === item.quantity) return;
    writeStorage(
      nextQuantity <= 0
        ? current.filter((i) => i.variantId !== variantId)
        : current.map((i) => (i.variantId === variantId ? { ...i, quantity: nextQuantity } : i))
    );
  }, []);

  const applySnapshots = useCallback((snapshots: CartSnapshot[], locale: Locale) => {
    const synced = applyCartSnapshots(readStorage(), snapshots, locale);
    writeStorage(synced.items);
    return { removed: synced.removed, limited: synced.limited };
  }, []);

  const clear = useCallback(() => writeStorage([]), []);

  const value = useMemo<CartContextValue>(() => {
    const count = items.reduce((s, i) => s + i.quantity, 0);
    const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    return {
      items,
      count,
      subtotal,
      hydrated,
      addItem,
      removeItem,
      setQuantity,
      applySnapshots,
      clear,
    };
  }, [items, hydrated, addItem, removeItem, setQuantity, applySnapshots, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
