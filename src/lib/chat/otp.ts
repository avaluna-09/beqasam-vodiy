import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { isSupabaseConfigured } from "@/lib/db";
import { getOtpSecret } from "@/lib/security/secrets";

const OTP_TTL_MS = 10 * 60 * 1000;

export function generateOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashOtp(phone: string, code: string): string {
  return createHmac("sha256", getOtpSecret()).update(`otp:${phone}:${code}`).digest("hex");
}

export function otpExpiry(): string {
  return new Date(Date.now() + OTP_TTL_MS).toISOString();
}

export interface OtpDeliveryResult {
  ok: boolean;
  /** Only returned in local demo mode, never in production. */
  devCode?: string;
  error?: string;
}

/**
 * OTP delivery hook. In demo mode the code is returned to the UI so the flow
 * can be tested without an SMS provider. In production a server-only webhook
 * (e.g. an SMS gateway) must be configured — the code is never exposed to the
 * browser and a phone number alone never grants access.
 */
export async function deliverOtp(phone: string, code: string): Promise<OtpDeliveryResult> {
  if (!isSupabaseConfigured()) {
    // Demo codes may be shown locally or against an explicitly isolated QA
    // data directory. A public production build without Supabase must fail
    // closed instead of revealing a recovery code in the browser.
    const isolatedDemo =
      process.env.NODE_ENV !== "production" || Boolean(process.env.DEMO_DATA_DIR);
    if (!isolatedDemo) {
      return { ok: false, error: "otp_delivery_not_configured" };
    }
    return { ok: true, devCode: code };
  }

  const url = process.env.CHAT_OTP_WEBHOOK_URL;
  if (!url) {
    return { ok: false, error: "otp_delivery_not_configured" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.CHAT_OTP_WEBHOOK_TOKEN
          ? { Authorization: `Bearer ${process.env.CHAT_OTP_WEBHOOK_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ phone, code, purpose: "clothes-chat-recovery" }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, error: `otp_webhook_http_${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 200) : "otp_delivery_failed" };
  } finally {
    clearTimeout(timeout);
  }
}
