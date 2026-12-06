import { NextRequest, NextResponse } from "next/server";
import { getChatSession } from "@/lib/chat/session";
import { getChatStore } from "@/lib/chat/store";
import { createChatEventResponse } from "@/lib/chat/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await getChatSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const store = getChatStore();
  const thread = await store.getThreadBySessionHash(session.sessionHash);
  if (!thread) return NextResponse.json({ error: "no_thread" }, { status: 404 });

  return createChatEventResponse({
    signal: request.signal,
    threadId: thread.id,
    poll: () => store.getThread(thread.id),
    intervalMs: 3000,
  });
}
