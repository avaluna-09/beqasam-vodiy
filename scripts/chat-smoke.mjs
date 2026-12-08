/**
 * End-to-end chat smoke test against `next start` (demo mode).
 * Run: node scripts/chat-smoke.mjs [baseUrl]
 */
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";

const BASE = process.argv[2] ?? "http://localhost:3000";
let passed = 0;
let failed = 0;

function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name} ${extra}`);
  }
}

function envFromFile(name) {
  if (process.env[name]) return process.env[name];
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return process.env[name];
  const line = fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .find((l) => l.trim().startsWith(`${name}=`));
  if (!line) return process.env[name];
  return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${BASE}/ru`, { redirect: "manual" });
      if (res.status > 0) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Server did not start within 60s: ${BASE}`);
}

async function request(urlPath, { method = "GET", body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* html response */
  }
  const rawCookie = res.headers.get("set-cookie");
  return {
    status: res.status,
    headers: res.headers,
    text,
    json,
    setCookie: rawCookie,
    cookie: rawCookie ? rawCookie.split(";")[0].split(",")[0].trim() : null,
  };
}

function cookiePair(setCookie) {
  return setCookie ?? "";
}

await waitForServer();
console.log(`Chat smoke test against ${BASE}\n`);

// --- Guest isolation ---
const initial = await request("/api/chat/state");
check(
  "chat state is empty without a signed cookie",
  initial.status === 200 && initial.json?.thread === null && initial.json?.hasSession === false
);
const phoneLeak = await request(`/api/chat/state?phone=998901234567`);
check("phone number in query cannot unlock history", phoneLeak.status === 200 && phoneLeak.json?.thread === null);

// --- Launcher and product entry point ---
const home = await request("/ru");
check("storefront renders chat launcher", home.status === 200 && home.text.includes("Написать нам"));
const productPage = await request("/ru/product/silk-slip-dress");
check(
  "product page renders «Спросить у продавца»",
  productPage.status === 200 && productPage.text.includes("Спросить у продавца")
);

// --- Admin gates ---
const adminPageGate = await request("/admin/chats");
check(
  "/admin/chats redirects unauthenticated visitors",
  [302, 303, 307, 308].includes(adminPageGate.status) &&
    (adminPageGate.headers.get("location") ?? "").includes("/admin/login")
);
const adminApiGate = await request("/api/admin/chats");
check("admin chat API rejects unauthenticated requests", adminApiGate.status === 401);

const secret = envFromFile("SESSION_SECRET") || "dev-only-secret-change-me";
const adminCookie = `clothes_admin_session=admin.${createHmac("sha256", secret)
  .update("admin")
  .digest("hex")}`;
const adminPage = await request("/admin/chats", { cookie: adminCookie });
check(
  "/admin/chats opens with admin session",
  adminPage.status === 200 && adminPage.text.includes("Чаты покупателей")
);

// --- Customer identifies and sends a message with a product snapshot ---
const suffix = String(Date.now()).slice(-7).padStart(7, "0");
const phone = `+998 90 ${suffix.slice(0, 2)} ${suffix.slice(2, 5)} ${suffix.slice(5)}`;
const snapshot = {
  productId: "silk-slip-dress",
  slug: "silk-slip-dress",
  name: "Шёлковое платье",
  image: "/images/products/dress-1.jpg",
  price: 349000,
  variantId: "variant-dress-m",
  size: "M",
  color: "Чёрный",
  colorHex: "#101010",
};
const created = await request("/api/chat/threads", {
  method: "POST",
  body: { name: "Чат Смоук", phone, locale: "ru", productSnapshot: snapshot },
});
const guestCookie = cookiePair(created.cookie);
const threadId = created.json?.thread?.id;
check(
  "guest thread is created with a signed httpOnly cookie",
  created.status === 200 &&
    Boolean(threadId) &&
    guestCookie.startsWith("clothes_chat_session=") &&
    /httponly/i.test(created.setCookie ?? ""),
  JSON.stringify(created.json).slice(0, 200)
);
check(
  "product snapshot is attached to the dialog",
  created.json?.thread?.productSnapshot?.name === snapshot.name &&
    created.json?.thread?.productSnapshot?.size === "M" &&
    created.json?.thread?.productSnapshot?.color === "Чёрный"
);

const sent = await request("/api/chat/messages", {
  method: "POST",
  cookie: guestCookie,
  body: { body: "Здравствуйте! Есть ли размер M?" },
});
check(
  "customer message is saved",
  sent.status === 200 && sent.json?.message?.senderType === "customer",
  JSON.stringify(sent.json).slice(0, 200)
);

const customerState = await request("/api/chat/state", { cookie: guestCookie });
check(
  "history survives a refresh",
  customerState.status === 200 &&
    customerState.json?.messages?.length === 1 &&
    customerState.json?.thread?.id === threadId
);
check(
  "unread counters are tracked per side",
  customerState.json?.thread?.sellerUnread === 1 &&
    customerState.json?.thread?.customerUnread === 0
);

// --- Seller panel reads and replies ---
const adminList = await request("/api/admin/chats?search=чат%20смоук", { cookie: adminCookie });
check(
  "seller list finds the dialog by customer name",
  adminList.status === 200 && adminList.json?.threads?.some((t) => t.id === threadId),
  JSON.stringify(adminList.json).slice(0, 200)
);
const adminDetail = await request(`/api/admin/chats/${threadId}`, { cookie: adminCookie });
check(
  "seller sees the full history and customer phone",
  adminDetail.status === 200 &&
    adminDetail.json?.messages?.length === 1 &&
    adminDetail.json?.thread?.customerPhone === phone.replace(/\D/g, ""),
  JSON.stringify(adminDetail.json?.thread ?? {}).slice(0, 200)
);
const adminRead = await request(`/api/admin/chats/${threadId}/read`, {
  method: "POST",
  cookie: adminCookie,
});
check("seller can mark dialog as read", adminRead.status === 200);

const reply = await request(`/api/admin/chats/${threadId}/messages`, {
  method: "POST",
  cookie: adminCookie,
  body: { body: "Здравствуйте! Да, размер M в наличии." },
});
check(
  "seller reply is saved with seller identity",
  reply.status === 200 &&
    reply.json?.message?.senderType === "seller" &&
    Boolean(reply.json?.message?.senderName),
  JSON.stringify(reply.json).slice(0, 200)
);

const customerAfterReply = await request("/api/chat/state", { cookie: guestCookie });
check(
  "customer receives seller reply and unread badge",
  customerAfterReply.status === 200 &&
    customerAfterReply.json?.messages?.length === 2 &&
    customerAfterReply.json?.thread?.customerUnread === 1
);
const customerRead = await request("/api/chat/read", { method: "POST", cookie: guestCookie });
check(
  "customer can mark seller messages as read",
  customerRead.status === 200 && customerRead.json?.thread?.customerUnread === 0
);

const statusUpdate = await request(`/api/admin/chats/${threadId}/status`, {
  method: "POST",
  cookie: adminCookie,
  body: { status: "pending" },
});
check("seller can change dialog status", statusUpdate.status === 200 && statusUpdate.json?.thread?.status === "pending");
const assignUpdate = await request(`/api/admin/chats/${threadId}/assign`, {
  method: "POST",
  cookie: adminCookie,
  body: { operatorUserId: "demo-operator" },
});
check(
  "seller can assign dialog to another operator",
  assignUpdate.status === 200 &&
    assignUpdate.json?.thread?.assignedTo === "demo-operator" &&
    Boolean(assignUpdate.json?.thread?.assignedToName)
);

const eventsGate = await request("/api/chat/events");
check("customer SSE endpoint requires a session", eventsGate.status === 401);
const adminEventsGate = await request("/api/admin/chats/events");
check("admin SSE endpoint requires admin session", adminEventsGate.status === 401);

// --- OTP recovery on another device ---
const otpRequest = await request("/api/chat/otp/request", {
  method: "POST",
  body: { phone },
});
check(
  "demo OTP is issued without SMS",
  otpRequest.status === 200 && /^\d{6}$/.test(otpRequest.json?.devCode ?? ""),
  JSON.stringify(otpRequest.json).slice(0, 200)
);
const badOtp = await request("/api/chat/otp/verify", {
  method: "POST",
  body: { phone, code: "000000" === otpRequest.json?.devCode ? "111111" : "000000" },
});
check("wrong OTP is rejected", badOtp.status === 400);
const recovered = await request("/api/chat/otp/verify", {
  method: "POST",
  body: { phone, code: otpRequest.json.devCode },
});
const recoveredCookie = cookiePair(recovered.cookie);
check(
  "verified OTP restores history on a new device",
  recovered.status === 200 &&
    recoveredCookie.startsWith("clothes_chat_session=") &&
    recovered.json?.thread?.id === threadId &&
    recovered.json?.messages?.length === 2 &&
    recovered.json?.thread?.identityVerified === true,
  JSON.stringify(recovered.json).slice(0, 200)
);
const stillPrivate = await request("/api/chat/state");
check("history remains private to signed sessions", stillPrivate.status === 200 && stillPrivate.json?.thread === null);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
