import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import {
  CUSTOMER_COOKIE,
  CUSTOMER_TOKEN_TTL_SECONDS,
  createCustomerToken,
  customerKeyFromToken,
} from "./token";

/**
 * Server-only anonymous customer session. The token is httpOnly, so browser
 * JavaScript can never read the customer key (nor the derived storage key).
 */

export interface CustomerIdentity {
  /** Hashed key used by the repository; never sent to browser JS. */
  key: string;
  /** Set this on the response when a new token had to be created. */
  newToken: string | null;
}

export async function resolveCustomer(): Promise<CustomerIdentity> {
  const jar = await cookies();
  const existing = jar.get(CUSTOMER_COOKIE)?.value;
  const key = customerKeyFromToken(existing);
  if (key && existing) return { key, newToken: null };

  const token = createCustomerToken();
  return { key: customerKeyFromToken(token)!, newToken: token };
}

export function attachCustomerCookie<T extends NextResponse>(response: T, token: string): T {
  response.cookies.set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: CUSTOMER_TOKEN_TTL_SECONDS,
  });
  return response;
}
