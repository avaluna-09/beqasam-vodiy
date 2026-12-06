import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/db";
import type { StoreRepository } from "@/lib/db/repository";
import { getSessionSecret } from "@/lib/security/secrets";
import { toCustomerListProduct, type CustomerListProduct } from "./types";

/**
 * Demo-mode portability for favorites and recently viewed products.
 *
 * Vercel serverless functions have no shared writable filesystem: each instance
 * gets its own `/tmp`, so file-backed demo lists can disappear between two
 * page loads. In demo mode we therefore keep the small list of product IDs in
 * a signed httpOnly cookie. Product details are always resolved from the
 * current catalog, so prices and names never come from client input.
 *
 * Supabase mode is unaffected: the database remains the source of truth.
 */

const COOKIE = "clothes_demo_lists";
const VERSION = 1;
const TTL_SECONDS = 60 * 60 * 24 * 365;
const MAX_FAVORITES = 50;
const MAX_RECENT = 12;
const PRODUCT_ID = /^[A-Za-z0-9_-]{1,80}$/;

export interface DemoLists {
  favorites: string[];
  recent: string[];
}

interface DemoListsPayload extends DemoLists {
  v: number;
  exp: number;
}

export function demoListsEnabled(): boolean {
  return !isSupabaseConfigured();
}

function sign(encoded: string): string {
  return createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function cleanIds(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !PRODUCT_ID.test(item) || seen.has(item)) continue;
    seen.add(item);
    ids.push(item);
    if (ids.length >= limit) break;
  }
  return ids;
}

export function normalizeDemoLists(value: Partial<DemoLists> | null | undefined): DemoLists {
  return {
    favorites: cleanIds(value?.favorites, MAX_FAVORITES),
    recent: cleanIds(value?.recent, MAX_RECENT),
  };
}

/** Read and verify the cookie. Returns null when absent or invalid. */
export function readDemoLists(request: NextRequest): DemoLists | null {
  if (!demoListsEnabled()) return null;
  const token = request.cookies.get(COOKIE)?.value;
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (!safeEqual(sign(parts[0]), parts[1])) return null;

  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as unknown;
    if (!payload || typeof payload !== "object") return null;
    const candidate = payload as Partial<DemoListsPayload>;
    if (
      candidate.v !== VERSION ||
      !Number.isInteger(candidate.exp) ||
      candidate.exp! <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return normalizeDemoLists(candidate);
  } catch {
    return null;
  }
}

/** Attach the signed cookie only when the stored IDs actually changed. */
export function attachDemoListsCookie<T extends NextResponse>(
  response: T,
  lists: DemoLists,
  request?: NextRequest
): T {
  if (!demoListsEnabled()) return response;
  const next = normalizeDemoLists(lists);
  const previous = request ? readDemoLists(request) : null;
  if (
    previous &&
    previous.favorites.join("|") === next.favorites.join("|") &&
    previous.recent.join("|") === next.recent.join("|")
  ) {
    return response;
  }
  const payload: DemoListsPayload = {
    v: VERSION,
    exp: Math.floor(Date.now() / 1000) + TTL_SECONDS,
    favorites: next.favorites,
    recent: next.recent,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  response.cookies.set(COOKIE, `${encoded}.${sign(encoded)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_SECONDS,
  });
  return response;
}

/** Resolve demo cookie IDs through the catalog so no client-supplied data is trusted. */
export async function demoListProducts(
  store: StoreRepository,
  ids: string[]
): Promise<CustomerListProduct[]> {
  const products = await Promise.all(
    ids.map(async (id) => {
      try {
        return await store.adminGetProduct(id);
      } catch {
        return null;
      }
    })
  );
  return products.flatMap((product) => {
    const item = product ? toCustomerListProduct(product) : null;
    return item ? [item] : [];
  });
}

/** Cookie IDs when valid; repository IDs only to seed an older browser. */
export async function currentDemoIds(
  store: StoreRepository,
  key: string,
  request: NextRequest
): Promise<DemoLists> {
  const fromCookie = readDemoLists(request);
  if (fromCookie) return fromCookie;
  const [favorites, recent] = await Promise.all([
    store.getFavorites(key),
    store.getRecentlyViewed(key, 12),
  ]);
  return normalizeDemoLists({
    favorites: favorites.map((product) => product.id),
    recent: recent.map((product) => product.id),
  });
}
