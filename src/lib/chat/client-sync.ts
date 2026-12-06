import type { ChatMessage, ChatThread } from "@/types";

/**
 * Client-side merge helpers for chat refreshes.
 *
 * A refresh must never remove a message that is already on screen, and an older
 * in-flight response must never overwrite a newer thread state. Callers still
 * guard requests with a sequence number; these functions are the second layer
 * that makes out-of-order or partially failed refreshes harmless.
 */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
  );
}

/** Keeps the newest known version of every thread returned by the server. */
export function mergeThreads(current: ChatThread[], incoming: ChatThread[]): ChatThread[] {
  const byId = new Map(current.map((thread) => [thread.id, thread]));
  return incoming.map((thread) => {
    const previous = byId.get(thread.id);
    if (!previous || thread.updatedAt >= previous.updatedAt) return thread;
    return previous;
  });
}

/** Applies a thread patch locally without risking a stale overwrite later. */
export function mergeThreadPatch(
  threads: ChatThread[],
  updated: ChatThread
): ChatThread[] {
  return threads.map((thread) => (thread.id === updated.id ? updated : thread));
}

/**
 * Adds or updates one thread while keeping every other thread in the list.
 * A conversation refresh must not replace the filtered thread list, and a
 * stale response must not roll back a newer state of the same thread.
 */
export function upsertThread(
  threads: ChatThread[],
  updated: ChatThread
): ChatThread[] {
  const index = threads.findIndex((thread) => thread.id === updated.id);
  if (index < 0) return [...threads, updated];
  if (threads[index].updatedAt > updated.updatedAt) return threads;
  const next = threads.slice();
  next[index] = updated;
  return next;
}
