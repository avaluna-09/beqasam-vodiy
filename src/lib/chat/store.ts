import "server-only";
import { resolveDataBackend } from "@/lib/db";
import type {
  ChatMessage,
  ChatOperator,
  ChatProductSnapshot,
  ChatSenderType,
  ChatState,
  ChatThread,
  ChatThreadFilters,
  ChatThreadStatus,
} from "@/types";
import type { ChatProductSnapshotInput } from "./validation";
import { DemoChatRepository } from "./demo-chat-store";
import { SupabaseChatRepository } from "./supabase-chat-store";

export interface ChatIdentifyData {
  sessionHash: string;
  name: string;
  phone: string;
  locale: "ru" | "uz";
  productSnapshot: ChatProductSnapshotInput | null;
}

export interface ChatRepository {
  readonly mode: "demo" | "supabase";

  getOrCreateThread(input: ChatIdentifyData): Promise<ChatThread>;
  getThreadBySessionHash(sessionHash: string): Promise<ChatThread | null>;
  getThread(threadId: string): Promise<ChatThread | null>;
  getState(sessionHash: string): Promise<ChatState>;
  attachSession(threadId: string, sessionHash: string): Promise<void>;
  listMessages(threadId: string): Promise<ChatMessage[]>;
  addMessage(input: {
    threadId: string;
    senderType: ChatSenderType;
    body: string;
    senderId?: string | null;
    senderName?: string | null;
  }): Promise<ChatMessage>;
  markCustomerRead(threadId: string): Promise<void>;
  markSellerRead(threadId: string): Promise<void>;
  setStatus(threadId: string, status: ChatThreadStatus): Promise<ChatThread>;
  assign(threadId: string, operatorUserId: string | null): Promise<ChatThread>;
  setIdentityVerified(threadId: string, verified: boolean): Promise<ChatThread>;
  updateProductSnapshot(threadId: string, snapshot: ChatProductSnapshot): Promise<ChatThread>;
  findThreadByPhone(phone: string): Promise<ChatThread | null>;
  listThreads(filters?: ChatThreadFilters): Promise<ChatThread[]>;
  createOtp(input: { phone: string; codeHash: string; expiresAt: string }): Promise<void>;
  consumeOtp(input: { phone: string; codeHash: string }): Promise<boolean>;
  listOperators(): Promise<ChatOperator[]>;
  upsertOperator(input: ChatOperator): Promise<ChatOperator>;
}

let chatRepo: ChatRepository | null = null;

export function getChatStore(): ChatRepository {
  if (chatRepo) return chatRepo;
  const backend = resolveDataBackend();
  chatRepo = backend.kind === "supabase" ? new SupabaseChatRepository() : new DemoChatRepository();
  return chatRepo;
}
