import { NextRequest, NextResponse } from "next/server";
import { getAdminChatIdentity } from "@/lib/chat/admin";
import { getChatStore } from "@/lib/chat/store";
import { chatStatusSchema } from "@/lib/chat/validation";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await getAdminChatIdentity())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = chatStatusSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "validation" }, { status: 400 });

  try {
    const thread = await getChatStore().setStatus(id, parsed.data.status);
    return NextResponse.json({ ok: true, thread });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
