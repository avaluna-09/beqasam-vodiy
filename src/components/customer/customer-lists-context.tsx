"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "@/types";
import { toCustomerListProduct, type CustomerListProduct } from "@/lib/customer/types";

/**
 * Client-side view of server-backed customer lists. The initial state is
 * always empty on the server and on the first client render; data is fetched
 * after mount, exactly like the cart, so hydration stays deterministic.
 * Browser storage is never used for these lists.
 */

interface CustomerListsValue {
  favorites: CustomerListProduct[];
  recent: CustomerListProduct[];
  favoriteIds: Set<string>;
  loading: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  toggleFavorite: (product: Product, favorite?: boolean) => Promise<void>;
  removeFavorite: (productId: string) => Promise<void>;
  trackView: (productId: string) => Promise<void>;
  clearRecent: () => Promise<void>;
}

const CustomerListsContext = createContext<CustomerListsValue | null>(null);
const EMPTY: CustomerListProduct[] = [];

function isListProduct(value: unknown): value is CustomerListProduct {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<CustomerListProduct>;
  return (
    typeof item.id === "string" &&
    typeof item.slug === "string" &&
    typeof item.name_ru === "string" &&
    typeof item.name_uz === "string" &&
    (typeof item.image === "string" || item.image === null) &&
    typeof item.price === "number" &&
    Number.isFinite(item.price) &&
    typeof item.available === "boolean"
  );
}

function parseItems(data: unknown): CustomerListProduct[] | null {
  if (!data || typeof data !== "object") return null;
  const items = (data as { items?: unknown }).items;
  if (!Array.isArray(items)) return null;
  return items.filter(isListProduct);
}

async function readItems(response: Response): Promise<CustomerListProduct[] | null> {
  if (!response.ok) return null;
  try {
    return parseItems(await response.json());
  } catch {
    return null;
  }
}

function postJson(url: string, method: "POST" | "DELETE", body?: unknown): Promise<Response> {
  return fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
}

export function CustomerListsProvider({ children }: { children: ReactNode }) {
  const [favorites, setFavorites] = useState<CustomerListProduct[]>(EMPTY);
  const [recent, setRecent] = useState<CustomerListProduct[]>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/customer/lists", { cache: "no-store" });
      if (!response.ok) throw new Error("lists_unavailable");
      const data: unknown = await response.json();
      if (!data || typeof data !== "object") throw new Error("invalid_response");
      const source = data as { favorites?: unknown; recent?: unknown };
      if (!Array.isArray(source.favorites) || !Array.isArray(source.recent)) {
        throw new Error("invalid_response");
      }
      setFavorites(source.favorites.filter(isListProduct));
      setRecent(source.recent.filter(isListProduct));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const toggleFavorite = useCallback(
    async (product: Product, favorite?: boolean) => {
      const dto = toCustomerListProduct(product);
      if (!dto) return;
      const previous = favorites;
      const next = favorite ?? !favoriteIdsCache(previous, dto.id);
      setFavorites((current) =>
        next
          ? current.some((i) => i.id === dto.id)
            ? current
            : [dto, ...current]
          : current.filter((i) => i.id !== dto.id)
      );
      try {
        const response = await postJson("/api/customer/favorites", "POST", {
          productId: dto.id,
          favorite: next,
        });
        const items = await readItems(response);
        if (!items) throw new Error("update_failed");
        setFavorites(items);
        setError(false);
      } catch {
        setFavorites(previous);
        setError(true);
      }
    },
    [favorites]
  );

  const removeFavorite = useCallback(
    async (productId: string) => {
      const previous = favorites;
      setFavorites((current) => current.filter((i) => i.id !== productId));
      try {
        const response = await postJson("/api/customer/favorites", "DELETE", { productId });
        const items = await readItems(response);
        if (!items) throw new Error("update_failed");
        setFavorites(items);
        setError(false);
      } catch {
        setFavorites(previous);
        setError(true);
      }
    },
    [favorites]
  );

  const trackView = useCallback(async (productId: string) => {
    try {
      const response = await postJson("/api/customer/recent", "POST", { productId });
      const items = await readItems(response);
      if (!items) throw new Error("track_failed");
      setRecent(items);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  const clearRecent = useCallback(async () => {
    const previous = recent;
    setRecent(EMPTY);
    try {
      const response = await postJson("/api/customer/recent", "DELETE");
      if (!response.ok) throw new Error("clear_failed");
      setRecent(EMPTY);
      setError(false);
    } catch {
      setRecent(previous);
      setError(true);
    }
  }, [recent]);

  const favoriteIds = useMemo(() => new Set(favorites.map((i) => i.id)), [favorites]);

  const value = useMemo<CustomerListsValue>(
    () => ({
      favorites,
      recent,
      favoriteIds,
      loading,
      error,
      refresh,
      toggleFavorite,
      removeFavorite,
      trackView,
      clearRecent,
    }),
    [
      favorites,
      recent,
      favoriteIds,
      loading,
      error,
      refresh,
      toggleFavorite,
      removeFavorite,
      trackView,
      clearRecent,
    ]
  );

  return <CustomerListsContext.Provider value={value}>{children}</CustomerListsContext.Provider>;
}

function favoriteIdsCache(items: CustomerListProduct[], id: string): boolean {
  return items.some((item) => item.id === id);
}

export function useCustomerLists(): CustomerListsValue {
  const value = useContext(CustomerListsContext);
  if (!value) throw new Error("useCustomerLists must be used within CustomerListsProvider");
  return value;
}
