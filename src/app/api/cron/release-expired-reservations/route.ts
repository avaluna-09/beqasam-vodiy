import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function safeEqual(a: string, b: string): boolean {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}

/**
 * Scheduled cleanup for expired SKU reservations. Called by Vercel Cron or any
 * external scheduler with `Authorization: Bearer $CRON_SECRET`. No secret means
 * no cleanup: the route fails closed.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const limit = checkRateLimit(`cron-release:${ip}`);

  if (!secret || !limit.allowed || !safeEqual(authorization, `Bearer ${secret}`)) {
    return NextResponse.json(
      { error: limit.allowed ? "unauthorized" : "rate_limit" },
      {
        status: limit.allowed ? 401 : 429,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  }

  const released = await getStore().releaseExpiredReservations();
  return NextResponse.json(
    { ok: true, released },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
