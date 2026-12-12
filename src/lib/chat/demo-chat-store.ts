import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
import { brandConfig } from "@/lib/brand/config";

/** Local file-backed chat storage for DEMO mode only. */
interface ThreadRecord extends ChatThread {
  sessionHashes: string[];
}

interface OtpRecord {
  id: string;
  phone: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  usedAt: string | null;
  createdAt: string;
}

interface ChatDb {
  threads: ThreadRecord[];
  messages: ChatMessage[];
  otps: OtpRecord[];
  operators: ChatOperator[];
}

const DATA_DIR =
  process.env.DEMO_DATA_DIR ??
  (process.env.VERCEL
    ? path.join(os.tmpdir(), "clothes-demo-data")
    : path.join(process.cwd(), ".data"));
const DATA_FILE = path.join(DATA_DIR, "chat-db.json");

let cache: ChatDb | null = null;
let persistenceDisabled = false;
let lock: Promise<unknown> = Promise.resolve();

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
}

function freshDb(): ChatDb {
  return {
    threads: [],
    messages: [],
    otps: [],
    operators: [
      { userId: "demo-operator", displayName: `${brandConfig.name} · demo`, isActive: true },
    ],
  };
}

function load(): ChatDb {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as Partial<ChatDb>;
      cache = {
        threads: parsed.threads ?? [],
        messages: parsed.messages ?? [],
        otps: parsed.otps ?? [],
        operators: parsed.operators?.length
          ? parsed.operators
          : freshDb().operators,
      };
      return cache;
    }
  } catch {
    // corrupted file -> fresh demo chat store
  }
  cache = freshDb();
  persist();
  return cache;
}

function persist() {
  if (!cache || persistenceDisabled) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(cache, null, 2), "utf8");
  } catch {
    // Read-only serverless filesystems: keep the demo chat in memory only.
    persistenceDisabled = true;
  }
}

function withLock<T>(fn: () => T): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.catch(() => undefined);
  return run;
}

function publicThread(record: ThreadRecord, messages: ChatMessage[]): ChatThread {
  const { sessionHashes: _sessionHashes, ...thread } = record;
  const last = messages
    .filter((m) => m.threadId === record.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return { ...thread, lastMessage: last ?? null };
}

function operatorName(db: ChatDb, id: string | null): string | null {
  if (!id) return null;
  return db.operators.find((o) => o.userId === id)?.displayName ?? null;
}

function toPublic(db: ChatDb, record: ThreadRecord): ChatThread {
  const last = db.messages
    .filter((m) => m.threadId === record.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return {
    ...publicThread(record, db.messages),
    lastMessage: last ?? null,
    assignedToName: operatorName(db, record.assignedTo),
  };
}

function normalizeSnapshot(snapshot: ChatProductSnapshotInput | ChatProductSnapshot | null | undefined): ChatProductSnapshot | null {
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

export class DemoChatRepository implements ChatRepository {
  readonly mode = "demo" as const;

  async getOrCreateThread(input: ChatIdentifyData): Promise<ChatThread> {
    return withLock(() => {
      const db = load();
      const existing = db.threads.find((t) => t.sessionHashes.includes(input.sessionHash));
      if (existing) {
        existing.customerName = input.name;
        existing.customerPhone = input.phone;
        existing.locale = input.locale;
        if (input.productSnapshot) {
          existing.productSnapshot = normalizeSnapshot(input.productSnapshot);
        }
        existing.updatedAt = new Date().toISOString();
        persist();
        return toPublic(db, existing);
      }

      const now = new Date().toISOString();
      const record: ThreadRecord = {
        id: uid("thread"),
        customerName: input.name,
        customerPhone: input.phone,
        locale: input.locale,
        status: "open",
        assignedTo: null,
        assignedToName: null,
        productSnapshot: normalizeSnapshot(input.productSnapshot),
        customerUnread: 0,
        sellerUnread: 0,
        identityVerified: false,
        createdAt: now,
        updatedAt: now,
        lastMessageAt: now,
        lastMessage: null,
        sessionHashes: [input.sessionHash],
      };
      db.threads.push(record);
      persist();
      return toPublic(db, record);
    });
  }

  async getThreadBySessionHash(sessionHash: string): Promise<ChatThread | null> {
    const db = load();
    const record = db.threads.find((t) => t.sessionHashes.includes(sessionHash));
    return record ? toPublic(db, record) : null;
  }

  async getThread(threadId: string): Promise<ChatThread | null> {
    const db = load();
    const record = db.threads.find((t) => t.id === threadId);
    return record ? toPublic(db, record) : null;
  }

  async getState(sessionHash: string): Promise<ChatState> {
    const db = load();
    const record = db.threads.find((t) => t.sessionHashes.includes(sessionHash));
    if (!record) {
      return { thread: null, messages: [], hasSession: true, demoMode: true };
    }
    return {
      thread: toPublic(db, record),
      messages: db.messages
        .filter((m) => m.threadId === record.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      hasSession: true,
      demoMode: true,
    };
  }

  async attachSession(threadId: string, sessionHash: string): Promise<void> {
    return withLock(() => {
      const db = load();
      const record = db.threads.find((t) => t.id === threadId);
      if (!record) return;
      if (!record.sessionHashes.includes(sessionHash)) record.sessionHashes.push(sessionHash);
      persist();
    });
  }

  async listMessages(threadId: string): Promise<ChatMessage[]> {
    return load()
      .messages.filter((m) => m.threadId === threadId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async addMessage(input: {
    threadId: string;
    senderType: ChatSenderType;
    body: string;
    senderId?: string | null;
    senderName?: string | null;
  }): Promise<ChatMessage> {
    return withLock(() => {
      const db = load();
      const thread = db.threads.find((t) => t.id === input.threadId);
      if (!thread) throw new Error("THREAD_NOT_FOUND");
      const now = new Date().toISOString();
      const message: ChatMessage = {
        id: uid("msg"),
        threadId: input.threadId,
        senderType: input.senderType,
        senderId: input.senderId ?? null,
        senderName: input.senderName ?? null,
        body: input.body,
        readAt: input.senderType === "system" ? now : null,
        createdAt: now,
      };
      db.messages.push(message);
      thread.updatedAt = now;
      thread.lastMessageAt = now;
      if (input.senderType === "customer") thread.sellerUnread += 1;
      if (input.senderType === "seller") thread.customerUnread += 1;
      persist();
      return message;
    });
  }

  async markCustomerRead(threadId: string): Promise<void> {
    return withLock(() => {
      const db = load();
      const now = new Date().toISOString();
      for (const m of db.messages) {
        if (m.threadId === threadId && m.senderType === "seller" && !m.readAt) m.readAt = now;
      }
      const thread = db.threads.find((t) => t.id === threadId);
      if (thread) thread.customerUnread = 0;
      persist();
    });
  }

  async markSellerRead(threadId: string): Promise<void> {
    return withLock(() => {
      const db = load();
      const now = new Date().toISOString();
      for (const m of db.messages) {
        if (m.threadId === threadId && m.senderType === "customer" && !m.readAt) m.readAt = now;
      }
      const thread = db.threads.find((t) => t.id === threadId);
      if (thread) thread.sellerUnread = 0;
      persist();
    });
  }

  async setStatus(threadId: string, status: ChatThreadStatus): Promise<ChatThread> {
    return withLock(() => {
      const db = load();
      const thread = db.threads.find((t) => t.id === threadId);
      if (!thread) throw new Error("THREAD_NOT_FOUND");
      thread.status = status;
      thread.updatedAt = new Date().toISOString();
      persist();
      return toPublic(db, thread);
    });
  }

  async assign(threadId: string, operatorUserId: string | null): Promise<ChatThread> {
    return withLock(() => {
      const db = load();
      const thread = db.threads.find((t) => t.id === threadId);
      if (!thread) throw new Error("THREAD_NOT_FOUND");
      thread.assignedTo = operatorUserId;
      thread.updatedAt = new Date().toISOString();
      persist();
      return toPublic(db, thread);
    });
  }

  async setIdentityVerified(threadId: string, verified: boolean): Promise<ChatThread> {
    return withLock(() => {
      const db = load();
      const thread = db.threads.find((t) => t.id === threadId);
      if (!thread) throw new Error("THREAD_NOT_FOUND");
      thread.identityVerified = verified;
      thread.updatedAt = new Date().toISOString();
      persist();
      return toPublic(db, thread);
    });
  }

  async updateProductSnapshot(threadId: string, snapshot: ChatProductSnapshot): Promise<ChatThread> {
    return withLock(() => {
      const db = load();
      const thread = db.threads.find((t) => t.id === threadId);
      if (!thread) throw new Error("THREAD_NOT_FOUND");
      thread.productSnapshot = normalizeSnapshot(snapshot);
      thread.updatedAt = new Date().toISOString();
      persist();
      return toPublic(db, thread);
    });
  }

  async findThreadByPhone(phone: string): Promise<ChatThread | null> {
    const db = load();
    const record = [...db.threads]
      .filter((t) => t.customerPhone === phone)
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))[0];
    return record ? toPublic(db, record) : null;
  }

  async listThreads(filters: ChatThreadFilters = {}): Promise<ChatThread[]> {
    const db = load();
    let threads = [...db.threads];
    if (filters.status) threads = threads.filter((t) => t.status === filters.status);
    if (filters.assignedTo) threads = threads.filter((t) => t.assignedTo === filters.assignedTo);
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      threads = threads.filter((t) => {
        const lastBody = db.messages
          .filter((m) => m.threadId === t.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.body ?? "";
        return [t.customerName, t.customerPhone, t.productSnapshot?.name ?? "", lastBody]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
    }
    threads.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    return threads.slice(0, filters.limit ?? 100).map((t) => toPublic(db, t));
  }

  async createOtp(input: { phone: string; codeHash: string; expiresAt: string }): Promise<void> {
    return withLock(() => {
      const db = load();
      db.otps.push({
        id: uid("otp"),
        phone: input.phone,
        codeHash: input.codeHash,
        expiresAt: input.expiresAt,
        attempts: 0,
        usedAt: null,
        createdAt: new Date().toISOString(),
      });
      persist();
    });
  }

  async consumeOtp(input: { phone: string; codeHash: string }): Promise<boolean> {
    return withLock(() => {
      const db = load();
      const now = Date.now();
      const record = [...db.otps]
        .filter((o) => o.phone === input.phone && !o.usedAt && new Date(o.expiresAt).getTime() > now)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!record || record.attempts >= 5) return false;
      if (record.codeHash !== input.codeHash) {
        record.attempts += 1;
        persist();
        return false;
      }
      record.usedAt = new Date().toISOString();
      persist();
      return true;
    });
  }

  async listOperators(): Promise<ChatOperator[]> {
    return load().operators.filter((o) => o.isActive);
  }

  async upsertOperator(input: ChatOperator): Promise<ChatOperator> {
    return withLock(() => {
      const db = load();
      const existing = db.operators.find((o) => o.userId === input.userId);
      if (existing) {
        existing.displayName = input.displayName;
        existing.isActive = input.isActive;
      } else {
        db.operators.push({ ...input });
      }
      persist();
      return { ...input };
    });
  }
}
