import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ChatRepository } from "../src/lib/chat/store";

let dataDir: string;
let store: ChatRepository;

const sessionHash = (value: string) => createHash("sha256").update(value).digest("hex");

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "clothes-chat-"));
  process.env.DEMO_DATA_DIR = dataDir;
  const chatModule = await import("../src/lib/chat/store");
  store = chatModule.getChatStore();
}, 30000);

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  delete process.env.DEMO_DATA_DIR;
}, 30000);

describe("demo chat store", () => {
  it("creates a thread, keeps history and tracks unread counters", async () => {
    const hash = sessionHash("session-a");
    const thread = await store.getOrCreateThread({
      sessionHash: hash,
      name: "Азиза",
      phone: "998901234567",
      locale: "ru",
      productSnapshot: {
        productId: "product-1",
        name: "Шёлковое платье",
        price: 349000,
        size: "M",
      },
    });

    expect(thread.status).toBe("open");
    expect(thread.productSnapshot?.name).toBe("Шёлковое платье");

    const customerMessage = await store.addMessage({
      threadId: thread.id,
      senderType: "customer",
      body: "Есть ли размер M?",
    });
    expect(customerMessage.body).toBe("Есть ли размер M?");

    await store.addMessage({
      threadId: thread.id,
      senderType: "seller",
      body: "Да, размер M в наличии",
      senderId: "demo-operator",
      senderName: "Менеджер BEQASAM VODIY",
    });

    let state = await store.getState(hash);
    expect(state.messages).toHaveLength(2);
    expect(state.thread?.sellerUnread).toBe(1);
    expect(state.thread?.customerUnread).toBe(1);

    await store.markCustomerRead(thread.id);
    await store.markSellerRead(thread.id);
    state = await store.getState(hash);
    expect(state.thread?.customerUnread).toBe(0);
    expect(state.thread?.sellerUnread).toBe(0);

    const found = await store.listThreads({ search: "шёлковое" });
    expect(found.some((t) => t.id === thread.id)).toBe(true);
  });

  it("supports OTP recovery with a new signed session", async () => {
    const hash = sessionHash("session-b");
    const thread = await store.getOrCreateThread({
      sessionHash: hash,
      name: "Бахтиёр",
      phone: "998901111111",
      locale: "uz",
      productSnapshot: null,
    });

    await store.createOtp({
      phone: "998901111111",
      codeHash: "correct-hash",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    expect(await store.consumeOtp({ phone: "998901111111", codeHash: "wrong-hash" })).toBe(false);
    expect(await store.consumeOtp({ phone: "998901111111", codeHash: "correct-hash" })).toBe(true);
    expect(await store.consumeOtp({ phone: "998901111111", codeHash: "correct-hash" })).toBe(false);

    const recoveredHash = sessionHash("session-b-recovered");
    await store.attachSession(thread.id, recoveredHash);
    await store.setIdentityVerified(thread.id, true);
    const state = await store.getState(recoveredHash);
    expect(state.thread?.id).toBe(thread.id);
    expect(state.thread?.identityVerified).toBe(true);
  });

  it("updates status and assignment", async () => {
    const hash = sessionHash("session-c");
    const thread = await store.getOrCreateThread({
      sessionHash: hash,
      name: "Дилшод",
      phone: "998902222222",
      locale: "ru",
      productSnapshot: null,
    });
    const closed = await store.setStatus(thread.id, "closed");
    expect(closed.status).toBe("closed");
    const assigned = await store.assign(thread.id, "demo-operator");
    expect(assigned.assignedTo).toBe("demo-operator");
    expect(assigned.assignedToName).toBe("BEQASAM VODIY · demo");
  });
});
