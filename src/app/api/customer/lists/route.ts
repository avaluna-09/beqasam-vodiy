import type { NextRequest } from "next/server";
import {
  attachDemoListsCookie,
  demoListProducts,
  demoListsEnabled,
  readDemoLists,
} from "@/lib/customer/demo-lists";
import {
  customerIdentity,
  customerRateLimit,
  customerRespond,
} from "@/lib/customer/server";
import { toCustomerListProduct, type CustomerListProduct } from "@/lib/customer/types";

export const dynamic = "force-dynamic";

/** Real favorites + recently viewed products for the current anonymous cookie. */
export async function GET(request: NextRequest) {
  const limited = customerRateLimit("lists", request);
  if (limited) return limited;

  const identity = await customerIdentity();
  if (!identity.ok) return identity.response;
  const { key, newToken, store } = identity;

  try {
    // In demo mode the signed cookie is portable across serverless instances;
    // the file repository is only used to seed browsers that predate it.
    if (demoListsEnabled()) {
      const cookieLists = readDemoLists(request);
      if (cookieLists) {
        const [favorites, recent] = await Promise.all([
          demoListProducts(store, cookieLists.favorites),
          demoListProducts(store, cookieLists.recent),
        ]);
        return customerRespond({ favorites, recent }, newToken);
      }
      const [favoriteProducts, recentProducts] = await Promise.all([
        store.getFavorites(key),
        store.getRecentlyViewed(key, 12),
      ]);
      const favorites = favoriteProducts
        .map(toCustomerListProduct)
        .filter((p): p is CustomerListProduct => p !== null);
      const recent = recentProducts
        .map(toCustomerListProduct)
        .filter((p): p is CustomerListProduct => p !== null);
      const response = await customerRespond({ favorites, recent }, newToken);
      return attachDemoListsCookie(
        response,
        { favorites: favorites.map((p) => p.id), recent: recent.map((p) => p.id) },
        request
      );
    }

    const [favorites, recent] = await Promise.all([
      store.getFavorites(key),
      store.getRecentlyViewed(key, 12),
    ]);
    return customerRespond(
      {
        favorites: favorites
          .map(toCustomerListProduct)
          .filter((p): p is CustomerListProduct => p !== null),
        recent: recent
          .map(toCustomerListProduct)
          .filter((p): p is CustomerListProduct => p !== null),
      },
      newToken
    );
  } catch {
    return customerRespond({ error: "storage_unavailable" }, newToken, 500);
  }
}
