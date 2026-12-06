import { NextRequest, NextResponse } from "next/server";
import { checkRateLimitWithLimit } from "@/lib/rate-limit";
import { getChatSession } from "@/lib/chat/session";
import { getChatStore } from "@/lib/chat/store";
import { chatMessageSchema } from "@/lib/chat/validation";
import { sendChatNotification } from "@/lib/telegram/notify";
import { isSupabaseConfigurationError } from "@/lib/db";

export async function POST(request: NextRequest) {
  const session = await getChatSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const limit = checkRateLimitWithLimit(`chat:message:${session.sessionId}`, 30);
  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limit", retryAfterSec: limit.retryAfterSec }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = chatMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation", code: parsed.error.issues[0]?.message }, { status: 400 });
  }

  let store: ReturnType<typeof getChatStore>;
  try {
    store = getChatStore();
  } catch (error) {
    if (isSupabaseConfigurationError(error)) {
      return NextResponse.json({ error: "chat_unavailable" }, { status: 503 });
    }
    throw error;
  }
  const thread = await store.getThreadBySessionHash(session.sessionHash);
  if (!thread) return NextResponse.json({ error: "no_thread" }, { status: 404 });

  const message = await store.addMessage({
    threadId: thread.id,
    senderType: "customer",
    body: parsed.data.body,
  });
  const updated = await store.getThread(thread.id);

  // Never let a notification failure break message delivery.
  try {
    if (updated) await sendChatNotification(updated, message);
  } catch {
    // ignore
  }

  return NextResponse.json({ ok: true, message, thread: updated });
}
