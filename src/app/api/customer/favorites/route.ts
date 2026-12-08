import type { NextRequest } from "next/server";
import {
  attachDemoListsCookie,
  currentDemoIds,
  demoListProducts,
  demoListsEnabled,
  normalizeDemoLists,
} from "@/lib/customer/demo-lists";
import type { DemoLists } from "@/lib/customer/demo-lists";
import type { StoreRepository } from "@/lib/db/repository";
import {
  customerIdentity,
  customerRateLimit,
  customerRespond,
  favoriteBodySchema,
  isActiveProduct,
  jsonBodyErrorResponse,
  readJsonBody,
  validationError,
  viewBodySchema,
} from "@/lib/customer/server";
import { toCustomerListProduct, type CustomerListProduct } from "@/lib/customer/types";

export const dynamic = "force-dynamic";

async function currentFavorites(
  store: StoreRepository,
  key: string,
  newToken: string | null,
  status = 200
) {
  try {
    const products = await store.getFavorites(key);
    const items = products
      .map(toCustomerListProduct)
      .filter((p): p is CustomerListProduct => p !== null);
    return customerRespond({ items }, newToken, status);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}

async function respondWithDemoFavorites(
  store: StoreRepository,
  lists: DemoLists,
  newToken: string | null,
  request: NextRequest,
  status = 200
) {
  try {
    const items = await demoListProducts(store, lists.favorites);
    const response = await customerRespond({ items }, newToken, status);
    return attachDemoListsCookie(response, lists, request);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}

export async function GET(request: NextRequest) {
  const limited = customerRateLimit("favorites-read", request);
  if (limited) return limited;
  const identity = await customerIdentity();
  if (!identity.ok) return identity.response;
  const { key, newToken, store } = identity;

  if (demoListsEnabled()) {
    const lists = await currentDemoIds(store, key, request);
    return respondWithDemoFavorites(store, lists, newToken, request);
  }
  return currentFavorites(store, key, newToken);
}

export async function POST(request: NextRequest) {
  const limited = customerRateLimit("favorites-write", request, 60);
  if (limited) return limited;

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);
  const parsed = favoriteBodySchema.safeParse(body.value);
  if (!parsed.success) return validationError(parsed.error.issues[0]);
  const { productId, favorite } = parsed.data;
  if (!(await isActiveProduct(productId))) return validationError({ path: ["productId"] });

  const identity = await customerIdentity();
  if (!identity.ok) return identity.response;
  const { key, newToken, store } = identity;

  if (demoListsEnabled()) {
    const lists = await currentDemoIds(store, key, request);
    lists.favorites = normalizeDemoLists({
      favorites: favorite
        ? [productId, ...lists.favorites.filter((id) => id !== productId)]
        : lists.favorites.filter((id) => id !== productId),
    }).favorites;
    // Mirror to the local repository on a best-effort basis; the signed cookie
    // remains authoritative when requests land on different instances.
    try {
      await store.setFavorite(key, productId, favorite);
    } catch {
      // Demo persistence is intentionally best-effort.
    }
    return respondWithDemoFavorites(store, lists, newToken, request);
  }

  try {
    await store.setFavorite(key, productId, favorite);
    return currentFavorites(store, key, newToken);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}

export async function DELETE(request: NextRequest) {
  const limited = customerRateLimit("favorites-write", request, 60);
  if (limited) return limited;

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);
  const parsed = viewBodySchema.safeParse(body.value);
  if (!parsed.success) return validationError(parsed.error.issues[0]);
  const { productId } = parsed.data;
  if (!(await isActiveProduct(productId))) return validationError({ path: ["productId"] });

  const identity = await customerIdentity();
  if (!identity.ok) return identity.response;
  const { key, newToken, store } = identity;

  if (demoListsEnabled()) {
    const lists = await currentDemoIds(store, key, request);
    lists.favorites = lists.favorites.filter((id) => id !== productId);
    try {
      await store.setFavorite(key, productId, false);
    } catch {
      // Demo persistence is intentionally best-effort.
    }
    return respondWithDemoFavorites(store, lists, newToken, request);
  }

  try {
    await store.setFavorite(key, productId, false);
    return currentFavorites(store, key, newToken);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}
