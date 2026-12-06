import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
import type { ChatIdentifyData, ChatRepository } from "./store";
import type { ChatProductSnapshotInput } from "./validation";

type ThreadRow = {
  id: string;
  customer_name: string;
  customer_phone: string;
  locale: "ru" | "uz";
  status: ChatThreadStatus;
  assigned_to: string | null;
  assigned_to_name?: string | null;
  chat_operators?: { display_name: string } | { display_name: string }[] | null;
  product_snapshot: ChatProductSnapshot | null;
  customer_unread: number;
  seller_unread: number;
  identity_verified: boolean;
  created_at: string;
  updated_at: string;
  last_message_at: string;
};

type MessageRow = {
  id: string;
  thread_id: string;
  sender_type: ChatSenderType;
  sender_id: string | null;
  sender_name?: string | null;
  body: string;
  read_at: string | null;
  created_at: string;
};

const THREAD_SELECT = "*, assigned_to:chat_operators(display_name)";

function operatorDisplay(row: ThreadRow): string | null {
  const join = row.chat_operators ?? row.assigned_to_name;
  if (Array.isArray(join)) return join[0]?.display_name ?? null;
  if (join && typeof join === "object") return join.display_name;
  return typeof join === "string" ? join : null;
}

function mapThread(row: ThreadRow, lastMessage: ChatMessage | null = null): ChatThread {
  return {
    id: row.id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    locale: row.locale,
    status: row.status,
    assignedTo: row.assigned_to,
    assignedToName: operatorDisplay(row),
    productSnapshot: row.product_snapshot,
    customerUnread: row.customer_unread,
    sellerUnread: row.seller_unread,
    identityVerified: row.identity_verified,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastMessageAt: row.last_message_at,
    lastMessage,
  };
}

function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    threadId: row.thread_id,
    senderType: row.sender_type,
    senderId: row.sender_id,
    senderName: row.sender_name ?? null,
    body: row.body,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

function normalizeSnapshot(
  snapshot: ChatProductSnapshotInput | ChatProductSnapshot | null | undefined
): ChatProductSnapshot | null {
  if (!snapshot) return null;
  return {
    productId: snapshot.productId,
    slug: snapshot.slug ?? null,
    name: snapshot.name,
    image: snapshot.image ?? null,
    price: snapshot.price ?? null,
    variantId: snapshot.variantId ?? null,
    size: snapshot.size ?? null,
    color: snapshot.color ?? null,
    colorHex: snapshot.colorHex ?? null,
  };
}

export class SupabaseChatRepository implements ChatRepository {
  readonly mode = "supabase" as const;
  private client: SupabaseClient;

  constructor() {
    this.client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );
  }

  private async getLastMessage(threadId: string): Promise<ChatMessage | null> {
    const { data } = await this.client
      .from("chat_messages")
      .select("*")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data ? mapMessage(data as MessageRow) : null;
  }

  async getOrCreateThread(input: ChatIdentifyData): Promise<ChatThread> {
    const existing = await this.getThreadBySessionHash(input.sessionHash);
    if (existing) {
      const { error } = await this.client
        .from("chat_threads")
        .update({
          customer_name: input.name,
          customer_phone: input.phone,
          locale: input.locale,
          ...(input.productSnapshot ? { product_snapshot: normalizeSnapshot(input.productSnapshot) } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
      return (await this.getThread(existing.id)) ?? existing;
    }

    const { data: thread, error } = await this.client
      .from("chat_threads")
      .insert({
        customer_name: input.name,
        customer_phone: input.phone,
        locale: input.locale,
        product_snapshot: normalizeSnapshot(input.productSnapshot),
      })
      .select(THREAD_SELECT)
      .single();
    if (error || !thread) throw new Error(error?.message ?? "THREAD_CREATE_FAILED");

    const { error: sessionError } = await this.client
      .from("chat_thread_sessions")
      .insert({ thread_id: (thread as ThreadRow).id, session_hash: input.sessionHash });
    if (sessionError) throw new Error(sessionError.message);
    return mapThread(thread as ThreadRow);
  }

  async getThreadBySessionHash(sessionHash: string): Promise<ChatThread | null> {
    const { data: session } = await this.client
      .from("chat_thread_sessions")
      .select("thread_id")
      .eq("session_hash", sessionHash)
      .maybeSingle();
    if (!session) return null;
    return this.getThread((session as { thread_id: string }).thread_id);
  }

  async getThread(threadId: string): Promise<ChatThread | null> {
    const { data, error } = await this.client
      .from("chat_threads")
      .select(THREAD_SELECT)
      .eq("id", threadId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const last = await this.getLastMessage(threadId);
    return mapThread(data as ThreadRow, last);
  }

  async getState(sessionHash: string): Promise<ChatState> {
    const thread = await this.getThreadBySessionHash(sessionHash);
    if (!thread) return { thread: null, messages: [], hasSession: true, demoMode: false };
    return {
      thread,
      messages: await this.listMessages(thread.id),
      hasSession: true,
      demoMode: false,
    };
  }

  async attachSession(threadId: string, sessionHash: string): Promise<void> {
    const { error } = await this.client
      .from("chat_thread_sessions")
      .upsert({ thread_id: threadId, session_hash: sessionHash }, { onConflict: "session_hash" });
    if (error) throw new Error(error.message);
  }

  async listMessages(threadId: string): Promise<ChatMessage[]> {
    const { data, error } = await this.client
      .from("chat_messages")
      .select("*")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return ((data ?? []) as MessageRow[]).map(mapMessage);
  }

  async addMessage(input: {
    threadId: string;
    senderType: ChatSenderType;
    body: string;
    senderId?: string | null;
    senderName?: string | null;
  }): Promise<ChatMessage> {
    const { data, error } = await this.client
      .from("chat_messages")
      .insert({
        thread_id: input.threadId,
        sender_type: input.senderType,
        sender_id: input.senderId ?? null,
        sender_name: input.senderName ?? null,
        body: input.body,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "MESSAGE_CREATE_FAILED");
    return mapMessage(data as MessageRow);
  }

  async markCustomerRead(threadId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.client
      .from("chat_messages")
      .update({ read_at: now })
      .eq("thread_id", threadId)
      .eq("sender_type", "seller")
      .is("read_at", null);
    await this.client.from("chat_threads").update({ customer_unread: 0 }).eq("id", threadId);
  }

  async markSellerRead(threadId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.client
      .from("chat_messages")
      .update({ read_at: now })
      .eq("thread_id", threadId)
      .eq("sender_type", "customer")
      .is("read_at", null);
    await this.client.from("chat_threads").update({ seller_unread: 0 }).eq("id", threadId);
  }

  async setStatus(threadId: string, status: ChatThreadStatus): Promise<ChatThread> {
    const { error } = await this.client
      .from("chat_threads")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", threadId);
    if (error) throw new Error(error.message);
    return (await this.getThread(threadId))!;
  }

  async assign(threadId: string, operatorUserId: string | null): Promise<ChatThread> {
    const { error } = await this.client
      .from("chat_threads")
      .update({ assigned_to: operatorUserId, updated_at: new Date().toISOString() })
      .eq("id", threadId);
    if (error) throw new Error(error.message);
    return (await this.getThread(threadId))!;
  }

  async setIdentityVerified(threadId: string, verified: boolean): Promise<ChatThread> {
    const { error } = await this.client
      .from("chat_threads")
      .update({ identity_verified: verified, updated_at: new Date().toISOString() })
      .eq("id", threadId);
    if (error) throw new Error(error.message);
    return (await this.getThread(threadId))!;
  }

  async updateProductSnapshot(threadId: string, snapshot: ChatProductSnapshot): Promise<ChatThread> {
    const { error } = await this.client
      .from("chat_threads")
      .update({ product_snapshot: normalizeSnapshot(snapshot), updated_at: new Date().toISOString() })
      .eq("id", threadId);
    if (error) throw new Error(error.message);
    return (await this.getThread(threadId))!;
  }

  async findThreadByPhone(phone: string): Promise<ChatThread | null> {
    const { data } = await this.client
      .from("chat_threads")
      .select(THREAD_SELECT)
      .eq("customer_phone", phone)
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data ? mapThread(data as ThreadRow) : null;
  }

  async listThreads(filters: ChatThreadFilters = {}): Promise<ChatThread[]> {
    let q = this.client
      .from("chat_threads")
      .select(THREAD_SELECT)
      .order("last_message_at", { ascending: false })
      .limit(filters.limit ?? 100);
    if (filters.status) q = q.eq("status", filters.status);
    if (filters.assignedTo) q = q.eq("assigned_to", filters.assignedTo);
    if (filters.search) {
      const s = filters.search.trim();
      q = q.or(`customer_name.ilike.%${s}%,customer_phone.ilike.%${s}%`);
    }
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as ThreadRow[];
    if (!rows.length) return [];

    const messages = await this.client
      .from("chat_messages")
      .select("*")
      .in("thread_id", rows.map((r) => r.id))
      .order("created_at", { ascending: false });
    const byThread = new Map<string, ChatMessage>();
    for (const row of (messages.data ?? []) as MessageRow[]) {
      if (!byThread.has(row.thread_id)) byThread.set(row.thread_id, mapMessage(row));
    }
    return rows.map((row) => mapThread(row, byThread.get(row.id) ?? null));
  }

  async createOtp(input: { phone: string; codeHash: string; expiresAt: string }): Promise<void> {
    const { error } = await this.client.from("chat_otps").insert({
      phone: input.phone,
      code_hash: input.codeHash,
      expires_at: input.expiresAt,
      attempts: 0,
      created_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }

  async consumeOtp(input: { phone: string; codeHash: string }): Promise<boolean> {
    const { data, error } = await this.client.rpc("chat_consume_otp", {
      p_phone: input.phone,
      p_code_hash: input.codeHash,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  }

  async listOperators(): Promise<ChatOperator[]> {
    const { data, error } = await this.client
      .from("chat_operators")
      .select("user_id, display_name, is_active")
      .eq("is_active", true)
      .order("display_name");
    if (error) throw new Error(error.message);
    return ((data ?? []) as { user_id: string; display_name: string; is_active: boolean }[]).map((o) => ({
      userId: o.user_id,
      displayName: o.display_name,
      isActive: o.is_active,
    }));
  }

  async upsertOperator(input: ChatOperator): Promise<ChatOperator> {
    const { error } = await this.client.from("chat_operators").upsert(
      {
        user_id: input.userId,
        display_name: input.displayName,
        is_active: input.isActive,
      },
      { onConflict: "user_id" }
    );
    if (error) throw new Error(error.message);
    return input;
  }
}
