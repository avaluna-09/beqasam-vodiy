import { NextRequest, NextResponse } from "next/server";
import { checkRateLimitWithLimit } from "@/lib/rate-limit";
import { getChatStore } from "@/lib/chat/store";
import {
  CHAT_COOKIE,
  chatSessionCookieOptions,
  createChatSession,
  getChatSession,
} from "@/lib/chat/session";
import { chatIdentifySchema } from "@/lib/chat/validation";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
  const limit = checkRateLimitWithLimit(`chat:create:${ip}`, 8);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limit", retryAfterSec: limit.retryAfterSec }, { status: 429 });
  }

  const body = await readJsonBody(request, 64 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);
  const parsed = chatIdentifySchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation", code: parsed.error.issues[0]?.message }, { status: 400 });
  }
  if (parsed.data.website) {
    return NextResponse.json({ ok: true, thread: null, messages: [], hasSession: false, demoMode: getChatStore().mode === "demo" });
  }

  try {
    const existing = await getChatSession();
    const session = existing ?? createChatSession();
    const store = getChatStore();
    await store.getOrCreateThread({
      sessionHash: session.sessionHash,
      name: parsed.data.name,
      phone: parsed.data.phone,
      locale: parsed.data.locale,
      productSnapshot: parsed.data.productSnapshot ?? null,
    });
    const state = await store.getState(session.sessionHash);

    const response = NextResponse.json({ ok: true, ...state });
    if (!existing) response.cookies.set(CHAT_COOKIE, session.token, chatSessionCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ error: "session_unavailable" }, { status: 503 });
  }
}
