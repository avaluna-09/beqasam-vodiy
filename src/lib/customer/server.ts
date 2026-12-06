import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/db";
import type { StoreRepository } from "@/lib/db/repository";
import { checkRateLimitWithLimit } from "@/lib/rate-limit";
import { attachCustomerCookie, resolveCustomer } from "./session";

/** Shared server-side plumbing for the anonymous customer-list APIs. */

export const productIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/, "invalid_product_id");

export const favoriteBodySchema = z.object({
  productId: productIdSchema,
  favorite: z.boolean(),
});

export const viewBodySchema = z.object({
  productId: productIdSchema,
});

export function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

/** Same in-memory limiter pattern as checkout, with more generous read limits. */
export function customerRateLimit(
  scope: string,
  request: NextRequest,
  maxRequests = 120
): NextResponse | null {
  const result = checkRateLimitWithLimit(`customer:${scope}:${clientIp(request)}`, maxRequests);
  if (result.allowed) return null;
  return NextResponse.json(
    { error: "rate_limit", retryAfterSec: result.retryAfterSec },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSec) } }
  );
}

export async function customerRespond(
  body: unknown,
  newToken: string | null,
  status = 200
): Promise<NextResponse> {
  const response = NextResponse.json(body, { status });
  return newToken ? attachCustomerCookie(response, newToken) : response;
}

export async function readJsonBody(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Product IDs are accepted only when a real active product exists. */
export async function isActiveProduct(productId: string): Promise<boolean> {
  try {
    const product = await getStore().adminGetProduct(productId);
    return Boolean(product && product.is_active);
  } catch {
    return false;
  }
}

export function validationError(issue?: { path?: (string | number)[] }): NextResponse {
  return NextResponse.json(
    { error: "validation", field: issue?.path?.join(".") ?? "body" },
    { status: 400 }
  );
}

export type CustomerIdentityResult =
  | { ok: true; key: string; newToken: string | null; store: StoreRepository }
  | { ok: false; response: NextResponse };

/**
 * A missing/invalid production SESSION_SECRET must produce a controlled 503
 * instead of an unhandled server exception that kills the whole page.
 */
export async function customerIdentity(): Promise<CustomerIdentityResult> {
  try {
    const identity = await resolveCustomer();
    return { ok: true, ...identity, store: getStore() };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "session_unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } }
      ),
    };
  }
}
