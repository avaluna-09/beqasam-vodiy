import { describe, expect, it } from "vitest";
import { landingPathForRole, visibleAdminNavItems } from "../src/lib/admin/navigation";
import { normalizeStaffRole, roleCan } from "../src/lib/admin/role-matrix";
import { deriveChatSummary, selectSellerDashboardData } from "../src/lib/admin/seller-dashboard";
import type { ChatMessage, ChatSenderType, ChatThread } from "../src/types";

function message(id: string, body: string, createdAt: string, senderType: ChatSenderType = "customer"): ChatMessage {
  return {
    id,
    threadId: "unused",
    senderType,
    senderId: senderType === "seller" ? "op-1" : null,
    senderName: senderType === "seller" ? "Продавец" : null,
    body,
    readAt: null,
    createdAt,
  };
}

function thread(id: string, overrides: Partial<ChatThread> = {}): ChatThread {
  return {
    id,
    customerName: "Покупатель",
    customerPhone: "998901234567",
    locale: "ru",
    status: "open",
    assignedTo: null,
    assignedToName: null,
    productSnapshot: null,
    customerUnread: 0,
    sellerUnread: 0,
    identityVerified: false,
    createdAt: "2026-11-23T09:00:00.000Z",
    updatedAt: "2026-11-23T09:00:00.000Z",
    lastMessageAt: "2026-11-23T09:00:00.000Z",
    lastMessage: null,
    ...overrides,
  };
}

const threads: ChatThread[] = [
  thread("mine-1", {
    assignedTo: "op-1",
    assignedToName: "Продавец",
    status: "open",
    sellerUnread: 2,
    lastMessageAt: "2026-11-24T10:05:00.000Z",
    lastMessage: message("msg-1", "Есть размер M?", "2026-11-24T10:05:00.000Z"),
  }),
  thread("mine-2", {
    assignedTo: "op-1",
    assignedToName: "Продавец",
    status: "closed",
    lastMessageAt: "2026-11-23T10:00:00.000Z",
    lastMessage: message("msg-old", "Спасибо", "2026-11-23T10:00:00.000Z", "seller"),
  }),
  thread("queue-1", {
    status: "pending",
    sellerUnread: 1,
    lastMessageAt: "2026-11-24T09:00:00.000Z",
    lastMessage: message("msg-queue", "Когда отправите?", "2026-11-24T09:00:00.000Z"),
  }),
  thread("queue-2", { status: "open", lastMessageAt: "2026-11-24T08:00:00.000Z" }),
  thread("other-operator", {
    assignedTo: "op-2",
    assignedToName: "Другой продавец",
    sellerUnread: 5,
    lastMessageAt: "2026-11-24T11:00:00.000Z",
    lastMessage: message("msg-other", "Чужой диалог", "2026-11-24T11:00:00.000Z"),
  }),
  thread("closed-unassigned", {
    status: "closed",
    sellerUnread: 3,
    lastMessageAt: "2026-11-24T12:00:00.000Z",
    lastMessage: message("msg-closed", "Закрытый диалог", "2026-11-24T12:00:00.000Z"),
  }),
];

describe("staff role matrix and landing", () => {
  it("keeps seller limited to chats while owner/admin/manager keep their permissions", () => {
    expect(roleCan("seller", "chats")).toBe(true);
    expect(roleCan("seller", "products")).toBe(false);
    expect(roleCan("seller", "orders")).toBe(false);
    expect(roleCan("seller", "settings")).toBe(false);
    expect(roleCan("manager", "products")).toBe(true);
    expect(roleCan("manager", "settings")).toBe(false);
    expect(roleCan("owner", "settings")).toBe(true);
    expect(roleCan("admin", "staff")).toBe(true);
    expect(roleCan(null, "chats")).toBe(false);
    expect(normalizeStaffRole("seller")).toBe("seller");
    expect(normalizeStaffRole("unknown")).toBeNull();
  });

  it("sends sellers to the chats-only landing and others to the main dashboard", () => {
    expect(landingPathForRole(null)).toBe("/admin/login");
    expect(landingPathForRole("seller")).toBe("/admin/seller");
    expect(landingPathForRole("manager")).toBe("/admin");
    expect(landingPathForRole("owner")).toBe("/admin");
    expect(landingPathForRole("admin")).toBe("/admin");
  });

  it("shows sellers only the seller dashboard and chats in navigation", () => {
    expect(visibleAdminNavItems("seller").map((item) => item.href)).toEqual(["/admin/seller", "/admin/chats"]);

    const managerLinks = visibleAdminNavItems("manager").map((item) => item.href);
    expect(managerLinks).toContain("/admin/seller");
    expect(managerLinks).toContain("/admin/looks");
    expect(managerLinks).not.toContain("/admin/settings");

    const ownerLinks = visibleAdminNavItems("owner").map((item) => item.href);
    expect(ownerLinks).toContain("/admin/settings");
    expect(ownerLinks).toContain("/admin/orders");
  });
});

describe("seller dashboard data selection", () => {
  it("selects only threads assigned to the current operator and unassigned open/pending threads", () => {
    const data = selectSellerDashboardData(threads, "op-1");

    expect(data.assigned.map((item) => item.id)).toEqual(["mine-1", "mine-2"]);
    expect(data.waiting.map((item) => item.id)).toEqual(["queue-1", "queue-2"]);
    expect(data.counts).toEqual({ assigned: 2, waiting: 2, unread: 3 });
    expect(data.recentMessages.map((item) => item.id)).toEqual(["msg-1", "msg-queue", "msg-old"]);
  });

  it("derives status counts, unread, assignment and last activity only from real threads", () => {
    const summary = deriveChatSummary(threads);

    expect(summary.total).toBe(6);
    expect(summary.byStatus).toEqual({ open: 3, pending: 1, closed: 2 });
    expect(summary.assigned).toBe(3);
    expect(summary.unassigned).toBe(3);
    expect(summary.unread).toBe(11);
    expect(summary.lastMessageAt).toBe("2026-11-24T12:00:00.000Z");
  });

  it("shows honest zeros and empty lists when there are no threads", () => {
    const data = selectSellerDashboardData([], "op-1");

    expect(data.assigned).toEqual([]);
    expect(data.waiting).toEqual([]);
    expect(data.recentMessages).toEqual([]);
    expect(data.counts).toEqual({ assigned: 0, waiting: 0, unread: 0 });
    expect(data.summary).toEqual({
      total: 0,
      byStatus: { open: 0, pending: 0, closed: 0 },
      assigned: 0,
      unassigned: 0,
      unread: 0,
      lastMessageAt: null,
    });
  });
});
