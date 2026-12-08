import { NextRequest, NextResponse } from "next/server";
import { checkRateLimitWithLimit } from "@/lib/rate-limit";
import { deliverOtp, generateOtpCode, hashOtp, otpExpiry } from "@/lib/chat/otp";
import { getChatStore } from "@/lib/chat/store";
import { chatOtpRequestSchema } from "@/lib/chat/validation";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  const limit = checkRateLimitWithLimit(`chat:otp:request:${ip}`, 5);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limit", retryAfterSec: limit.retryAfterSec }, { status: 429 });
  }

  const body = await readJsonBody(request, 4 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);
  const parsed = chatOtpRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation", code: "phone" }, { status: 400 });
  }

  try {
    const code = generateOtpCode();
    await getChatStore().createOtp({
      phone: parsed.data.phone,
      codeHash: hashOtp(parsed.data.phone, code),
      expiresAt: otpExpiry(),
    });
    const delivery = await deliverOtp(parsed.data.phone, code);
    if (!delivery.ok) {
      return NextResponse.json({ error: delivery.error ?? "otp_delivery_failed" }, { status: 502 });
    }

    return NextResponse.json({ ok: true, ...(delivery.devCode ? { devCode: delivery.devCode } : {}) });
  } catch {
    return NextResponse.json({ error: "session_unavailable" }, { status: 503 });
  }
}
