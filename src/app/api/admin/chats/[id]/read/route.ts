import { NextResponse } from "next/server";
import { getAdminChatIdentity } from "@/lib/chat/admin";
import { getChatStore } from "@/lib/chat/store";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminChatIdentity())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const store = getChatStore();
  const thread = await store.getThread(id);
  if (!thread) return NextResponse.json({ error: "not_found" }, { status: 404 });
  await store.markSellerRead(id);
  return NextResponse.json({ ok: true, thread: await store.getThread(id) });
}
