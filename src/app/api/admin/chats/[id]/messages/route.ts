import { NextRequest, NextResponse } from "next/server";
import { getAdminChatIdentity } from "@/lib/chat/admin";
import { getChatStore } from "@/lib/chat/store";
import { chatMessageSchema } from "@/lib/chat/validation";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const identity = await getAdminChatIdentity();
  if (!identity) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);
  const parsed = chatMessageSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation" }, { status: 400 });
  }

  const store = getChatStore();
  const thread = await store.getThread(id);
  if (!thread) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const message = await store.addMessage({
    threadId: id,
    senderType: "seller",
    body: parsed.data.body,
    senderId: identity.userId,
    senderName: identity.displayName,
  });
  return NextResponse.json({ ok: true, message, thread: await store.getThread(id) });
}
