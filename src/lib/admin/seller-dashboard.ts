import type { ChatMessage, ChatSenderType, ChatThread, ChatThreadStatus } from "@/types";

/** A real message from a real thread — no synthetic activity or metrics. */
export interface SellerRecentMessage {
  id: string;
  threadId: string;
  customerName: string;
  body: string;
  senderType: ChatSenderType;
  senderName: string | null;
  createdAt: string;
}

export interface ChatSummary {
  total: number;
  byStatus: Record<ChatThreadStatus, number>;
  assigned: number;
  unassigned: number;
  unread: number;
  lastMessageAt: string | null;
}

export const EMPTY_CHAT_SUMMARY: ChatSummary = {
  total: 0,
  byStatus: { open: 0, pending: 0, closed: 0 },
  assigned: 0,
  unassigned: 0,
  unread: 0,
  lastMessageAt: null,
};

export interface SellerDashboardData {
  assigned: ChatThread[];
  waiting: ChatThread[];
  recentMessages: SellerRecentMessage[];
  summary: ChatSummary;
  counts: {
    assigned: number;
    waiting: number;
    unread: number;
  };
}

function byRecentActivity(a: ChatThread, b: ChatThread): number {
  return b.lastMessageAt.localeCompare(a.lastMessageAt) || b.createdAt.localeCompare(a.createdAt);
}

/** Derives summary values only from threads returned by the chat repository. */
export function deriveChatSummary(threads: readonly ChatThread[]): ChatSummary {
  if (threads.length === 0) {
    return { ...EMPTY_CHAT_SUMMARY, byStatus: { ...EMPTY_CHAT_SUMMARY.byStatus } };
  }

  let assigned = 0;
  let unread = 0;
  let lastMessageAt: string | null = null;
  const byStatus: Record<ChatThreadStatus, number> = { open: 0, pending: 0, closed: 0 };

  for (const thread of threads) {
    byStatus[thread.status] += 1;
    if (thread.assignedTo) assigned += 1;
    unread += thread.sellerUnread;
    if (!lastMessageAt || thread.lastMessageAt > lastMessageAt) lastMessageAt = thread.lastMessageAt;
  }

  return {
    total: threads.length,
    byStatus,
    assigned,
    unassigned: threads.length - assigned,
    unread,
    lastMessageAt,
  };
}

/**
 * Pure selection over real threads. Assignment, status and unread values come
 * from stored threads; nothing is inferred about customer presence, orders or
 * response times.
 */
export function selectSellerDashboardData(
  threads: readonly ChatThread[],
  operatorUserId: string,
  displayLimit = 8
): SellerDashboardData {
  const assigned = threads
    .filter((thread) => thread.assignedTo === operatorUserId)
    .sort(byRecentActivity);
  const waiting = threads
    .filter((thread) => !thread.assignedTo && (thread.status === "open" || thread.status === "pending"))
    .sort(byRecentActivity);
  const relevant = [...assigned, ...waiting];
  const unread = relevant.reduce((total, thread) => total + thread.sellerUnread, 0);

  const recentMessages = relevant
    .flatMap((thread) => {
      const message: ChatMessage | null = thread.lastMessage;
      if (!message) return [];
      return [{
        id: message.id,
        threadId: thread.id,
        customerName: thread.customerName,
        body: message.body,
        senderType: message.senderType,
        senderName: message.senderName,
        createdAt: message.createdAt,
      }];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, displayLimit);

  return {
    assigned: assigned.slice(0, displayLimit),
    waiting: waiting.slice(0, displayLimit),
    recentMessages,
    summary: deriveChatSummary(threads),
    counts: {
      assigned: assigned.length,
      waiting: waiting.length,
      unread,
    },
  };
}
