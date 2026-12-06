import { NextRequest, NextResponse } from "next/server";
import { getAdminChatIdentity } from "@/lib/chat/admin";
import { getChatStore } from "@/lib/chat/store";
import { createChatEventResponse } from "@/lib/chat/sse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (!(await getAdminChatIdentity())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const store = getChatStore();
  return createChatEventResponse({
    signal: request.signal,
    poll: () => store.listThreads({ limit: 1 }),
    intervalMs: 2500,
  });
}
