import { NextRequest, NextResponse } from "next/server";
import { deriveChatSummary } from "@/lib/admin/seller-dashboard";
import { getAdminChatIdentity } from "@/lib/chat/admin";
import { getChatStore } from "@/lib/chat/store";
import type { ChatThreadStatus } from "@/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!(await getAdminChatIdentity())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const search = request.nextUrl.searchParams.get("search") ?? undefined;
  const rawStatus = request.nextUrl.searchParams.get("status");
  const status: ChatThreadStatus | undefined =
    rawStatus === "open" || rawStatus === "pending" || rawStatus === "closed" ? rawStatus : undefined;

  const store = getChatStore();
  // Summary is always derived from real, unfiltered threads so SSE refreshes
  // cannot leave stale or filtered counts on screen.
  const [threads, allThreads, operators] = await Promise.all([
    store.listThreads({ search, status, limit: 200 }),
    store.listThreads({ limit: 500 }),
    store.listOperators(),
  ]);
  return NextResponse.json(
    {
      ok: true,
      threads,
      operators,
      summary: deriveChatSummary(allThreads),
      demoMode: store.mode === "demo",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
