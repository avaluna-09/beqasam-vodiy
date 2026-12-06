import { NextResponse } from "next/server";
import { getChatSession } from "@/lib/chat/session";
import { getChatStore } from "@/lib/chat/store";

export async function POST() {
  const session = await getChatSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const store = getChatStore();
  const thread = await store.getThreadBySessionHash(session.sessionHash);
  if (!thread) return NextResponse.json({ error: "no_thread" }, { status: 404 });
  await store.markCustomerRead(thread.id);
  return NextResponse.json({ ok: true, thread: await store.getThread(thread.id) });
}
