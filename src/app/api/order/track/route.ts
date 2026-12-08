import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getStore, isSupabaseConfigurationError } from "@/lib/db";
import { ORDER_ACCESS_COOKIE, isValidOrderAccessToken } from "@/lib/order/access";
import type { TrackedOrderHistoryEvent } from "@/lib/db/repository";

export const dynamic = "force-dynamic";

function noStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

/** Returns only the order projection authorized by the httpOnly access cookie. */
export async function GET() {
  const token = (await cookies()).get(ORDER_ACCESS_COOKIE)?.value;
  if (!isValidOrderAccessToken(token)) {
    return noStore(NextResponse.json({ order: null, history: [] }));
  }

  try {
    const store = getStore();
    const order = await store.getOrderByAccessToken(token.trim());
    if (!order) return noStore(NextResponse.json({ order: null, history: [] }));

    const events: TrackedOrderHistoryEvent[] = await store.getOrderStatusHistory(order.id);
    return noStore(
      NextResponse.json({
        order,
        history: events.map(({ id, to_status, created_at }) => ({ id, to_status, created_at })),
      })
    );
  } catch (error) {
    if (isSupabaseConfigurationError(error)) {
      return noStore(NextResponse.json({ error: "store_unavailable" }, { status: 503 }));
    }
    throw error;
  }
}
