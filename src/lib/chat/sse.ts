import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { resolveDataBackend, type ResolvedDataBackend } from "@/lib/db";

interface ChatEventResponseOptions {
  signal: AbortSignal;
  /** Optional server-side poll, used in demo mode and as a safety net. */
  poll?: () => Promise<unknown> | unknown;
  intervalMs?: number;
  /** Restrict Supabase Realtime to one conversation (customer widget). */
  threadId?: string;
}

/**
 * Reuse one service-role Realtime client per server instance. Creating a fresh
 * client for every SSE request leaked WebSocket connections on every reconnect.
 */
let realtimeClient: SupabaseClient | null = null;
let channelSeq = 0;

function getRealtimeClient(backend: ResolvedDataBackend): SupabaseClient | null {
  if (backend.kind === "demo") return null;
  if (!realtimeClient) {
    realtimeClient = createClient(
      backend.config.url,
      backend.config.serviceRoleKey,
      { auth: { persistSession: false } }
    );
  }
  return realtimeClient;
}

/**
 * Server-Sent Events stream. Supabase Realtime is consumed with the service
 * role on the server (never exposed to browsers) and re-streamed as a simple
 * "refresh" signal. Demo mode uses polling; production also keeps a slow poll
 * as a safety net in case a Realtime connection drops.
 */
export function createChatEventResponse({
  signal,
  poll,
  intervalMs = 2500,
  threadId,
}: ChatEventResponseOptions): Response {
  // Fail before returning an SSE response if production has no Supabase
  // configuration; this prevents a misleading polling-only demo stream.
  const backend = resolveDataBackend();
  const encoder = new TextEncoder();
  let closed = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe: (() => void) | null = null;
  let abortHandler: (() => void) | null = null;
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (timer) clearInterval(timer);
    if (refreshTimer) clearTimeout(refreshTimer);
    if (abortHandler) signal.removeEventListener("abort", abortHandler);
    if (unsubscribe) unsubscribe();
    try {
      controllerRef?.close();
    } catch {
      // already closed by the runtime
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controllerRef = controller;
      const send = (event: { type: string; reason?: string }) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ ...event, at: new Date().toISOString() })}\n\n`));
        } catch {
          cleanup();
        }
      };

      // Realtime and the safety poll often fire within the same fraction of a
      // second. One coalesced signal is enough; the client also debounces.
      const queueRefresh = (reason: string) => {
        if (closed || refreshTimer) return;
        refreshTimer = setTimeout(() => {
          refreshTimer = null;
          send({ type: "refresh", reason });
        }, 120);
      };

      send({ type: "connected" });

      timer = setInterval(async () => {
        try {
          await poll?.();
          queueRefresh("poll");
        } catch {
          // a transient DB error must not kill the stream
        }
      }, intervalMs);

      const client = getRealtimeClient(backend);
      if (client) {
        try {
          channelSeq += 1;
          const channel = client.channel(`clothes-chat-${threadId ?? "all"}-${channelSeq}`);
          const onChange = () => queueRefresh("realtime");

          if (threadId) {
            channel.on(
              "postgres_changes",
              { event: "*", schema: "public", table: "chat_messages", filter: `thread_id=eq.${threadId}` },
              onChange
            );
            channel.on(
              "postgres_changes",
              { event: "*", schema: "public", table: "chat_threads", filter: `id=eq.${threadId}` },
              onChange
            );
          } else {
            channel.on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, onChange);
            channel.on("postgres_changes", { event: "*", schema: "public", table: "chat_threads" }, onChange);
          }
          channel.subscribe();
          unsubscribe = () => {
            void client.removeChannel(channel);
          };
        } catch {
          // polling remains active
        }
      }

      abortHandler = () => cleanup();
      if (signal.aborted) cleanup();
      else signal.addEventListener("abort", abortHandler, { once: true });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
