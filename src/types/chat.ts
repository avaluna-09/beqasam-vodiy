export type ChatThreadStatus = "open" | "pending" | "closed";
export type ChatSenderType = "customer" | "seller" | "system";

/** Product context attached to a conversation (never trusted for pricing). */
export interface ChatProductSnapshot {
  productId: string;
  slug?: string | null;
  name: string;
  image?: string | null;
  price?: number | null;
  variantId?: string | null;
  size?: string | null;
  color?: string | null;
  colorHex?: string | null;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderType: ChatSenderType;
  senderId: string | null;
  senderName: string | null;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface ChatOperator {
  userId: string;
  displayName: string;
  isActive: boolean;
}

export interface ChatThread {
  id: string;
  customerName: string;
  customerPhone: string;
  locale: "ru" | "uz";
  status: ChatThreadStatus;
  assignedTo: string | null;
  assignedToName: string | null;
  productSnapshot: ChatProductSnapshot | null;
  customerUnread: number;
  sellerUnread: number;
  identityVerified: boolean;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  lastMessage: ChatMessage | null;
}

export interface ChatState {
  thread: ChatThread | null;
  messages: ChatMessage[];
  hasSession: boolean;
  demoMode: boolean;
}

export interface ChatThreadFilters {
  search?: string;
  status?: ChatThreadStatus;
  assignedTo?: string;
  limit?: number;
}
