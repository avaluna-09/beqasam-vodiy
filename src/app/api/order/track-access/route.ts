import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/db";
import {
  ORDER_ACCESS_COOKIE,
  ORDER_ACCESS_TTL_SECONDS,
  isValidOrderAccessToken,
} from "@/lib/order/access";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  token: z.string().min(1).max(64),
});

function noStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

function safeLocale(value: string | null): "ru" | "uz" {
  return value === "uz" ? "uz" : "ru";
}

function grantAccess(
  response: NextResponse,
  request: NextRequest,
  token: string
): NextResponse {
  response.cookies.set(ORDER_ACCESS_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ORDER_ACCESS_TTL_SECONDS,
  });
  return response;
}

/**
 * Legacy links: exchange the token in a redirect before any page renders.
 * The secret is never passed to a Server Component or serialized into HTML.
 */
export async function GET(request: NextRequest) {
  const locale = safeLocale(request.nextUrl.searchParams.get("locale"));
  const cleanUrl = new URL(`/${locale}/order/track`, request.nextUrl.origin);
  const errorUrl = new URL(`/${locale}/order/track?error=invalid`, request.nextUrl.origin);
  const token = request.nextUrl.searchParams.get("token");

  if (!isValidOrderAccessToken(token)) {
    return noStore(NextResponse.redirect(errorUrl, 303));
  }

  const limit = checkRateLimit(`order-track:${clientIp(request)}`);
  if (!limit.allowed) {
    return noStore(NextResponse.redirect(errorUrl, 303));
  }

  const normalized = token.trim();
  const order = await getStore().getOrderByAccessToken(normalized);
  if (!order) {
    return noStore(NextResponse.redirect(errorUrl, 303));
  }

  return grantAccess(noStore(NextResponse.redirect(cleanUrl, 303)), request, normalized);
}

/**
 * Exchanges an order access token for a short-lived httpOnly cookie.
 * The token is never written to a URL, browser storage or a visible input.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return noStore(NextResponse.json({ error: "bad_origin" }, { status: 403 }));
  }

  const limit = checkRateLimit(`order-track:${clientIp(request)}`);
  if (!limit.allowed) {
    return noStore(
      NextResponse.json(
        { error: "rate_limit", retryAfterSec: limit.retryAfterSec },
        { status: 429 }
      )
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStore(NextResponse.json({ error: "invalid_json" }, { status: 400 }));
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success || !isValidOrderAccessToken(parsed.data.token)) {
    return noStore(NextResponse.json({ error: "invalid_token" }, { status: 400 }));
  }

  const token = parsed.data.token.trim();
  const order = await getStore().getOrderByAccessToken(token);
  if (!order) {
    return noStore(NextResponse.json({ error: "invalid_token" }, { status: 400 }));
  }

  return grantAccess(noStore(NextResponse.json({ ok: true })), request, token);
}
