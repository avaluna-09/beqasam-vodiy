import { describe, expect, it } from "vitest";
import { mergeMessages, mergeThreadPatch, mergeThreads, upsertThread } from "@/lib/chat/client-sync";
import type { ChatMessage, ChatThread } from "@/types";

function message(id: string, createdAt: string, body = id): ChatMessage {
  return {
    id,
    threadId: "thread-1",
    senderType: "customer",
    senderId: null,
    senderName: null,
    body,
    readAt: null,
    createdAt,
  };
}

function thread(id: string, updatedAt: string, sellerUnread = 0): ChatThread {
  return {
    id,
    customerName: "Алина",
    customerPhone: "998901234567",
    locale: "ru",
    status: "open",
    assignedTo: null,
    assignedToName: null,
    productSnapshot: null,
    customerUnread: 0,
    sellerUnread,
    identityVerified: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt,
    lastMessageAt: updatedAt,
    lastMessage: null,
  };
}

describe("chat refresh merging", () => {
  it("never drops a loaded message and removes duplicates", () => {
    const current = [message("m1", "2026-01-01T00:00:01.000Z"), message("m2", "2026-01-01T00:00:02.000Z")];
    const incoming = [message("m2", "2026-01-01T00:00:02.000Z"), message("m2", "2026-01-01T00:00:02.000Z")];

    const merged = mergeMessages(current, incoming);
    expect(merged.map((m) => m.id)).toEqual(["m1", "m2"]);
  });

  it("sorts merged messages chronologically regardless of fetch order", () => {
    const merged = mergeMessages(
      [message("later", "2026-01-01T00:00:03.000Z")],
      [message("earlier", "2026-01-01T00:00:01.000Z"), message("middle", "2026-01-01T00:00:02.000Z")]
    );
    expect(merged.map((m) => m.id)).toEqual(["earlier", "middle", "later"]);
  });

  it("keeps a newer local thread when a stale response arrives", () => {
    const current = [thread("t1", "2026-01-01T00:00:05.000Z", 0)];
    const stale = [thread("t1", "2026-01-01T00:00:02.000Z", 3)];

    expect(mergeThreads(current, stale)[0].sellerUnread).toBe(0);
  });

  it("accepts a newer server thread", () => {
    const current = [thread("t1", "2026-01-01T00:00:02.000Z", 3)];
    const fresh = [thread("t1", "2026-01-01T00:00:05.000Z", 0)];

    expect(mergeThreads(current, fresh)[0].sellerUnread).toBe(0);
  });

  it("patches only the matching thread", () => {
    const current = [thread("t1", "2026-01-01T00:00:02.000Z", 1), thread("t2", "2026-01-01T00:00:02.000Z", 1)];
    const patched = mergeThreadPatch(current, thread("t2", "2026-01-01T00:00:03.000Z", 0));

    expect(patched.map((t) => t.sellerUnread)).toEqual([1, 0]);
  });

  it("conversation refresh keeps every other thread in the list", () => {
    const current = [thread("t1", "2026-01-01T00:00:02.000Z", 1), thread("t2", "2026-01-01T00:00:02.000Z", 1)];

    const updated = upsertThread(current, thread("t1", "2026-01-01T00:00:03.000Z", 0));
    expect(updated.map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(updated[0].sellerUnread).toBe(0);
  });

  it("conversation refresh cannot roll back a newer thread", () => {
    const current = [thread("t1", "2026-01-01T00:00:05.000Z", 0)];

    expect(upsertThread(current, thread("t1", "2026-01-01T00:00:02.000Z", 3))[0].sellerUnread).toBe(0);
  });
});
