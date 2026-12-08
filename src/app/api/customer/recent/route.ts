import type { NextRequest } from "next/server";
import {
  attachDemoListsCookie,
  currentDemoIds,
  demoListProducts,
  demoListsEnabled,
} from "@/lib/customer/demo-lists";
import type { StoreRepository } from "@/lib/db/repository";
import {
  customerIdentity,
  customerRateLimit,
  customerRespond,
  isActiveProduct,
  jsonBodyErrorResponse,
  readJsonBody,
  validationError,
  viewBodySchema,
} from "@/lib/customer/server";
import { toCustomerListProduct, type CustomerListProduct } from "@/lib/customer/types";

export const dynamic = "force-dynamic";

async function currentRecent(
  store: StoreRepository,
  key: string,
  newToken: string | null,
  status = 200
) {
  try {
    const products = await store.getRecentlyViewed(key, 12);
    const items = products
      .map(toCustomerListProduct)
      .filter((p): p is CustomerListProduct => p !== null);
    return customerRespond({ items }, newToken, status);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}

async function respondWithDemoRecent(
  store: StoreRepository,
  lists: Awaited<ReturnType<typeof currentDemoIds>>,
  newToken: string | null,
  request: NextRequest,
  status = 200,
  extra: Record<string, unknown> = {}
) {
  try {
    const items = await demoListProducts(store, lists.recent);
    const response = await customerRespond({ ...extra, items }, newToken, status);
    return attachDemoListsCookie(response, lists, request);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}

export async function GET(request: NextRequest) {
  const limited = customerRateLimit("recent-read", request);
  if (limited) return limited;
  const identity = await customerIdentity();
  if (!identity.ok) return identity.response;
  const { key, newToken, store } = identity;

  if (demoListsEnabled()) {
    const lists = await currentDemoIds(store, key, request);
    return respondWithDemoRecent(store, lists, newToken, request);
  }
  return currentRecent(store, key, newToken);
}

/** Explicit view event from the product page only — never from catalog renders. */
export async function POST(request: NextRequest) {
  const limited = customerRateLimit("recent-write", request, 90);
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
    lists.recent = [productId, ...lists.recent.filter((id) => id !== productId)].slice(0, 12);
    try {
      await store.trackProductView(key, productId);
    } catch {
      // Demo persistence is intentionally best-effort.
    }
    return respondWithDemoRecent(store, lists, newToken, request);
  }

  try {
    await store.trackProductView(key, productId);
    return currentRecent(store, key, newToken);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}

/** Only an explicit user action clears history. */
export async function DELETE(request: NextRequest) {
  const limited = customerRateLimit("recent-write", request, 90);
  if (limited) return limited;
  const identity = await customerIdentity();
  if (!identity.ok) return identity.response;
  const { key, newToken, store } = identity;

  if (demoListsEnabled()) {
    const lists = await currentDemoIds(store, key, request);
    lists.recent = [];
    try {
      await store.clearRecentlyViewed(key);
    } catch {
      // Demo persistence is intentionally best-effort.
    }
    return respondWithDemoRecent(store, lists, newToken, request, 200, { ok: true });
  }

  try {
    await store.clearRecentlyViewed(key);
    return customerRespond({ ok: true, items: [] }, newToken);
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}
