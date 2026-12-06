import { NextResponse } from "next/server";
import { getChatSession } from "@/lib/chat/session";
import { getChatStore } from "@/lib/chat/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = getChatStore();
  const session = await getChatSession();
  const state = session
    ? await store.getState(session.sessionHash)
    : { thread: null, messages: [], hasSession: false, demoMode: store.mode === "demo" };
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}
