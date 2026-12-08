import { NextRequest, NextResponse } from "next/server";
import { getAdminChatIdentity } from "@/lib/chat/admin";
import { getChatStore } from "@/lib/chat/store";
import { chatAssignSchema } from "@/lib/chat/validation";
import { jsonBodyErrorResponse, readJsonBody } from "@/lib/http/json-body";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await getAdminChatIdentity())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) return jsonBodyErrorResponse(body);
  const parsed = chatAssignSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "validation" }, { status: 400 });

  try {
    const thread = await getChatStore().assign(id, parsed.data.operatorUserId);
    return NextResponse.json({ ok: true, thread });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
