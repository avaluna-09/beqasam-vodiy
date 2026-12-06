import { NextRequest, NextResponse } from "next/server";
import { getChatSession } from "@/lib/chat/session";
import { getChatStore } from "@/lib/chat/store";
import { chatProductSnapshotSchema } from "@/lib/chat/validation";

export async function POST(request: NextRequest) {
  const session = await getChatSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = chatProductSnapshotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation" }, { status: 400 });
  }

  const store = getChatStore();
  const thread = await store.getThreadBySessionHash(session.sessionHash);
  if (!thread) return NextResponse.json({ error: "no_thread" }, { status: 404 });
  const updated = await store.updateProductSnapshot(thread.id, parsed.data);
  return NextResponse.json({ ok: true, thread: updated });
}
