import { NextRequest, NextResponse } from "next/server";
import { getStore, isSupabaseConfigurationError } from "@/lib/db";
import { isRegisteredPaymentMethod } from "@/lib/payments/registry";
import { checkoutSchema } from "@/lib/validation/checkout";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendOrderNotification } from "@/lib/telegram/notify";
import { formatPhone } from "@/lib/utils";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";
import {
  ORDER_ACCESS_COOKIE,
  ORDER_ACCESS_COOKIE_PATH,
  ORDER_ACCESS_TTL_SECONDS,
  isValidOrderAccessToken,
} from "@/lib/order/access";

/**
 * Server-side checkout. Prices and stock are read from the database inside
 * an atomic operation; submitted prices are never trusted. Telegram failure
 * does not invalidate the saved order.
 */
export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";

  const limit = checkRateLimit(`checkout:${ip}`);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limit", retryAfterSec: limit.retryAfterSec },
      { status: 429 }
    );
  }

  const body = await readJsonBody(request);
  if (!body.ok) return jsonBodyErrorResponse(body);

  const parsed = checkoutSchema.safeParse(body.value);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: "validation", field: first?.path?.join("."), code: first?.message },
      { status: 400 }
    );
  }
  const input = parsed.data;

  // Honeypot: bots fill hidden fields — pretend success without persisting
  if (input.website && input.website.length > 0) {
    return NextResponse.json({ ok: true, orderNumber: "CL-000000" });
  }

  let store: ReturnType<typeof getStore>;
  try {
    store = getStore();
  } catch (error) {
    if (isSupabaseConfigurationError(error)) {
      return NextResponse.json({ error: "store_unavailable" }, { status: 503 });
    }
    throw error;
  }

  // Only allow enabled payment preferences
  const settings = await store.getSettings();
  const enabledPayments = settings.payment_methods.filter((m) => m.enabled).map((m) => m.id);
  if (
    !isRegisteredPaymentMethod(input.payment_preference) ||
    !enabledPayments.includes(input.payment_preference)
  ) {
    return NextResponse.json({ error: "validation", code: "payment_method" }, { status: 400 });
  }

  const result = await store.createOrder({
    customer_name: input.customer_name,
    customer_phone: formatPhone(input.customer_phone),
    delivery_region: input.delivery_region,
    delivery_city: input.delivery_city,
    delivery_address: input.delivery_address,
    delivery_type: input.delivery_type,
    customer_comment: input.customer_comment || null,
    payment_preference: input.payment_preference,
    locale: input.locale,
    idempotency_key: input.idempotency_key,
    items: input.items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
  });

  if (!result.ok) {
    const status = result.error === "unavailable" ? 409 : result.error === "internal" ? 500 : 400;
    return NextResponse.json({ error: result.error, message: result.message }, { status });
  }

  const order = result.order;

  // Notify the owner; failure is recorded and retryable from the admin panel.
  try {
    const telegram = await sendOrderNotification(order);
    if (telegram.ok) {
      await store.markTelegramResult(order.id, true);
    } else if (!telegram.skipped) {
      await store.markTelegramResult(order.id, false, telegram.error);
    }
  } catch {
    // never fail the order because of notification problems
  }

  const response = NextResponse.json(
    { ok: true, orderNumber: order.order_number },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
  // Gate the order-success details to the browser that created the order
  response.cookies.set("clothes_last_order", order.order_number, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60,
    path: "/",
  });
  // Keep the tracking credential in an httpOnly cookie instead of passing it
  // through a client component prop or a Next.js Flight payload.
  if (isValidOrderAccessToken(order.access_token)) {
    const secure = request.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production";
    response.cookies.set(ORDER_ACCESS_COOKIE, order.access_token.trim(), {
      httpOnly: true,
      sameSite: "lax",
      secure,
      maxAge: ORDER_ACCESS_TTL_SECONDS,
      path: ORDER_ACCESS_COOKIE_PATH,
    });
    // Remove cookies created by older releases that used Path=/.
    response.headers.append(
      "Set-Cookie",
      `${ORDER_ACCESS_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`
    );
  }
  return response;
}
