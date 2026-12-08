import { NextRequest, NextResponse } from "next/server";
import { checkRateLimitWithLimit } from "@/lib/rate-limit";
import {
  CHAT_COOKIE,
  chatSessionCookieOptions,
  createChatSession,
} from "@/lib/chat/session";
import { hashOtp } from "@/lib/chat/otp";
import { getChatStore } from "@/lib/chat/store";
import { chatOtpVerifySchema } from "@/lib/chat/validation";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  const limit = checkRateLimitWithLimit(`chat:otp:verify:${ip}`, 10);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limit", retryAfterSec: limit.retryAfterSec }, { status: 429 });
  }

  const body = await readJsonBody(request, 4 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);
  const parsed = chatOtpVerifySchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation", code: "code" }, { status: 400 });
  }

  try {
    const store = getChatStore();
    const valid = await store.consumeOtp({
      phone: parsed.data.phone,
      codeHash: hashOtp(parsed.data.phone, parsed.data.code),
    });
    if (!valid) return NextResponse.json({ error: "invalid_code" }, { status: 400 });

    const thread = await store.findThreadByPhone(parsed.data.phone);
    if (!thread) return NextResponse.json({ error: "no_thread" }, { status: 404 });

    const session = createChatSession();
    await store.attachSession(thread.id, session.sessionHash);
    await store.setIdentityVerified(thread.id, true);
    const state = await store.getState(session.sessionHash);

    const response = NextResponse.json({ ok: true, ...state });
    response.cookies.set(CHAT_COOKIE, session.token, chatSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: "session_unavailable" }, { status: 503 });
  }
}
