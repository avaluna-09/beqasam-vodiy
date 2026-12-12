/**
 * Storefront/order smoke test. Production auth checks are the default;
 * set SMOKE_AUTH_MODE=development for isolated local demo-mode runs.
 * Run: node scripts/smoke-test.mjs [baseUrl]
 */
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import { printSmokeHttpSummary, sanitizeDiagnostic, smokeFetch } from "./smoke-http.mjs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const DATA_DIR = process.env.DEMO_DATA_DIR ?? path.join(process.cwd(), ".data");
const AUTH_MODE = process.env.SMOKE_AUTH_MODE === "development" ? "development" : "production";
let passed = 0;
let failed = 0;

function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name} ${sanitizeDiagnostic(extra)}`);
  }
}

async function waitForServer() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const remainingMs = Math.max(1, deadline - Date.now());
      const res = await fetch(`${BASE}/ru`, { redirect: "manual", signal: AbortSignal.timeout(Math.min(2000, remainingMs)) });
      if (res.status > 0) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, Math.min(250, Math.max(1, deadline - Date.now()))));
  }
  throw new Error("Server did not start within 60s");
}

async function get(path, opts = {}) {
  return smokeFetch(`${BASE}${path}`, { redirect: "manual", ...opts });
}

function envFromFile(name) {
  if (process.env[name]) return process.env[name];
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return undefined;
  const line = fs.readFileSync(file, "utf8").split(/\r?\n/).find((l) => l.trim().startsWith(`${name}=`));
  if (!line) return undefined;
  return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
}

function setCookieHeaders(response) {
  if (typeof response.headers.getSetCookie === "function") return response.headers.getSetCookie();
  const header = response.headers.get("set-cookie") ?? "";
  return header.split(/,(?=\s*[^;,=]+=)/).map((value) => value.trim()).filter(Boolean);
}

await waitForServer();
console.log(`Smoke test against ${BASE}\n`);

// --- Pages ---
const root = await get("/");
check("GET / redirects to default Uzbek locale", [301, 302, 307, 308].includes(root.status) && (root.headers.get("location") ?? "").includes("/uz"), `status=${root.status}`);

for (const p of ["/ru", "/uz", "/ru/women", "/ru/men", "/ru/catalog", "/ru/about", "/ru/delivery", "/ru/returns", "/ru/contact", "/ru/privacy", "/ru/terms", "/ru/cart", "/ru/checkout"]) {
  const res = await get(p);
  const html = await res.text();
  check(`GET ${p} -> 200 with content`, res.status === 200 && html.length > 1000, `status=${res.status}`);
}

const product = await get("/ru/product/silk-slip-dress");
const productHtml = await product.text();
check(
  "GET demo product page -> 200, noindex, and no Product JSON-LD",
  product.status === 200 && productHtml.includes("noindex") && !productHtml.includes("application/ld+json"),
  `status=${product.status}`
);

const missing = await get("/ru/product/does-not-exist");
check("unknown product -> 404", missing.status === 404, `status=${missing.status}`);

const sitemap = await get("/sitemap.xml");
const sitemapText = await sitemap.text();
check(
  "sitemap.xml lists both locales and excludes demo products",
  sitemap.status === 200 && sitemapText.includes("/ru/") && sitemapText.includes("/uz/") && !sitemapText.includes("/product/silk-slip-dress")
);

const robots = await get("/robots.txt");
const robotsText = await robots.text();
check("robots.txt disallows /admin", robots.status === 200 && robotsText.includes("Disallow: /admin"));

// --- Admin gate ---
const admin = await get("/admin");
check("GET /admin without session redirects to login", [302, 303, 307, 308].includes(admin.status) && (admin.headers.get("location") ?? "").includes("login"), `status=${admin.status}`);
const login = await get("/admin/login");
check("GET /admin/login -> 200", login.status === 200);

const sellerGate = await get("/admin/seller");
check(
  "GET /admin/seller without session redirects to login",
  [302, 303, 307, 308].includes(sellerGate.status) && (sellerGate.headers.get("location") ?? "").includes("login"),
  `status=${sellerGate.status}`
);
const secret = envFromFile("SESSION_SECRET") || "dev-only-secret-change-me";
const adminCookie = `clothes_admin_session=admin.${createHmac("sha256", secret)
  .update("admin")
  .digest("hex")}`;
const sellerPage = await get("/admin/seller", { headers: { cookie: adminCookie } });
check(
  AUTH_MODE === "production"
    ? "GET /admin/seller rejects demo session in production"
    : "GET /admin/seller accepts isolated local demo session",
  AUTH_MODE === "production"
    ? [302, 303, 307, 308].includes(sellerPage.status) && (sellerPage.headers.get("location") ?? "").includes("login")
    : sellerPage.status === 200,
  `status=${sellerPage.status}`
);
const looksPage = await get("/admin/looks", { headers: { cookie: adminCookie } });
check(
  AUTH_MODE === "production"
    ? "GET /admin/looks rejects demo session in production"
    : "GET /admin/looks accepts isolated local demo session",
  AUTH_MODE === "production"
    ? [302, 303, 307, 308].includes(looksPage.status) && (looksPage.headers.get("location") ?? "").includes("login")
    : looksPage.status === 200,
  `status=${looksPage.status}`
);

// --- Chat gates ---
const chatState = await get("/api/chat/state");
const chatStateBody = await chatState.json();
check("chat state is public-safe without a session", chatState.status === 200 && chatStateBody.thread === null && chatStateBody.hasSession === false);
const adminChats = await get("/api/admin/chats");
check("admin chat API rejects unauthenticated requests", adminChats.status === 401);

// --- Cart validate + checkout (demo data) ---
const dbPath = path.join(DATA_DIR, "demo-db.json");
const db = JSON.parse(fs.readFileSync(dbPath, "utf8"));
const dress = db.products.find((p) => p.slug === "silk-slip-dress");
const variant = dress.variants.find((v) => v.stock_quantity > 0);

const validate = await smokeFetch(`${BASE}/api/cart/validate`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ items: [{ variantId: variant.id, quantity: 1 }] }),
});
const validateBody = await validate.json();
check("cart/validate returns server price", validate.status === 200 && validateBody.results?.[0]?.unitPrice > 0, JSON.stringify(validateBody).slice(0, 200));

const oversizedJson = await smokeFetch(`${BASE}/api/checkout`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ customer_name: "x".repeat(70 * 1024) }),
});
check("oversized JSON request is rejected with 413", oversizedJson.status === 413, `status=${oversizedJson.status}`);

const key = `smoke-${Date.now()}`;
const payload = {
  customer_name: "Смоук Тест",
  customer_phone: "+998 (90) 123-45-67",
  delivery_region: "tashkent-city",
  delivery_city: "Ташкент",
  delivery_address: "ул. Тестовая, 1",
  delivery_type: "pickup",
  customer_comment: null,
  payment_preference: "on_confirmation",
  privacy_agreed: true,
  locale: "ru",
  idempotency_key: key,
  website: "",
  items: [{ variant_id: variant.id, quantity: 1 }],
};

const badPhone = await smokeFetch(`${BASE}/api/checkout`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ ...payload, customer_phone: "+7 900 123 45 67", idempotency_key: `${key}-bad` }),
});
check("checkout rejects non-UZ phone -> 400", badPhone.status === 400, `status=${badPhone.status}`);

const order1 = await smokeFetch(`${BASE}/api/checkout`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(payload),
});
const order1Body = await order1.json();
check("checkout creates order", order1.status === 200 && /^CL-\d{6}$/.test(order1Body.orderNumber ?? ""), JSON.stringify(order1Body).slice(0, 200));

const order2 = await smokeFetch(`${BASE}/api/checkout`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(payload),
});
const order2Body = await order2.json();
check("idempotent repeat returns same order", order2.status === 200 && order2Body.orderNumber === order1Body.orderNumber);

const foreignReplay = await smokeFetch(`${BASE}/api/checkout`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ ...payload, customer_phone: "+998 90 555 55 55" }),
});
check("idempotency key cannot replay an order to a different phone", foreignReplay.status === 400, `status=${foreignReplay.status}`);

const cookie = (order1.headers.get("set-cookie") ?? "").split(";")[0];
const success = await get(`/ru/order/success?number=${order1Body.orderNumber}`, { headers: { cookie } });
const successHtml = await success.text();
check("order success shows number + items with cookie", success.status === 200 && successHtml.includes(order1Body.orderNumber ?? "CL-") && successHtml.includes(dress.name_ru));

const successNoCookie = await get(`/ru/order/success?number=${order1Body.orderNumber}`);
const noCookieHtml = await successNoCookie.text();
check("order success without cookie hides item details", !noCookieHtml.includes(dress.name_ru));

// stock decremented exactly once despite two requests
const db2 = JSON.parse(fs.readFileSync(dbPath, "utf8"));
const v2 = db2.products.find((p) => p.slug === "silk-slip-dress").variants.find((v) => v.id === variant.id);
check("stock decremented once (idempotency)", v2.stock_quantity === variant.stock_quantity - 1, `before=${variant.stock_quantity} after=${v2.stock_quantity}`);

// --- Phase 5 hardening: fail-closed payments + secure tracking ---
const stubPayment = await smokeFetch(`${BASE}/api/checkout`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ ...payload, payment_preference: "click", idempotency_key: `${key}-stub` }),
});
check("inactive Click payment method is rejected", stubPayment.status === 400, `status=${stubPayment.status}`);

const trackPage = await get("/ru/order/track");
const trackHtml = await trackPage.text();
check(
  "tracking page has no token in URL/default value",
  trackPage.status === 200 && !trackHtml.includes("?token=") && !trackHtml.includes('defaultValue'),
  `status=${trackPage.status}`
);
check(
  "tracking headers prevent caching and referrer leaks",
  (trackPage.headers.get("cache-control") ?? "").includes("no-store") &&
    trackPage.headers.get("referrer-policy") === "no-referrer" &&
    trackPage.headers.get("x-frame-options") === "DENY" &&
    trackPage.headers.get("x-content-type-options") === "nosniff"
);

const badToken = await smokeFetch(`${BASE}/api/order/track-access`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ token: "00000000-0000-0000-0000-000000000000" }),
});
check(
  "invalid tracking token is rejected without a cookie",
  badToken.status === 400 && !(badToken.headers.get("set-cookie") ?? "").includes("clothes_order_access"),
  `status=${badToken.status}`
);

const createdOrder = db2.orders?.find((o) => o.order_number === order1Body.orderNumber);
const checkoutCookies = setCookieHeaders(order1).join("; ");
check(
  "checkout stores tracking access in a short-lived httpOnly cookie",
  checkoutCookies.includes("clothes_order_access=") &&
    checkoutCookies.includes("HttpOnly") &&
    /Max-Age=1800/i.test(checkoutCookies) &&
    /SameSite=Lax/i.test(checkoutCookies) &&
    /Path=\/api\/order\/track/i.test(checkoutCookies),
  "tracking credential must stay out of the response body"
);
check(
  "order success page does not expose the tracking token in Flight/HTML",
  success.status === 200 && !successHtml.includes(createdOrder?.access_token ?? "never-match"),
  `status=${success.status}`
);
const goodToken = await smokeFetch(`${BASE}/api/order/track-access`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ token: createdOrder?.access_token ?? "" }),
});
const accessSetCookie = setCookieHeaders(goodToken).find(
  (cookie) => cookie.startsWith("clothes_order_access=") && /Path=\/api\/order\/track/i.test(cookie)
) ?? "";
const accessCookie = accessSetCookie.split(";")[0];
check(
  "valid tracking token sets short-lived httpOnly cookie",
  goodToken.status === 200 &&
    accessCookie.startsWith("clothes_order_access=") &&
    accessSetCookie.includes("HttpOnly") &&
    /Max-Age=1800/i.test(accessSetCookie) &&
    /SameSite=Lax/i.test(accessSetCookie),
  `status=${goodToken.status}`
);
// The cookie path is scoped to /api/order/track, so it is not sent on this
// HTML request and cannot appear in Next Flight request-header serialization.
const trackedPage = await get("/ru/order/track");
const trackedHtml = await trackedPage.text();
const tracked = await get("/api/order/track", { headers: { cookie: accessCookie } });
const trackedBody = await tracked.json();
const hasTrackedOrderNumber = trackedBody.order?.order_number === order1Body.orderNumber;
const hasTrackedProductName = trackedBody.order?.items?.some((item) => item.product_name_snapshot === dress.name_ru);
const accessTokenForCheck = createdOrder?.access_token ?? "never-match";
const accessTokenIndex = trackedHtml.indexOf(accessTokenForCheck);
const exposesAccessToken = accessTokenIndex >= 0;
const tokenContext = !exposesAccessToken
  ? "absent"
  : trackedHtml.lastIndexOf("<script", accessTokenIndex) > trackedHtml.lastIndexOf("</script>", accessTokenIndex)
    ? "script"
    : trackedHtml.lastIndexOf("<", accessTokenIndex) > trackedHtml.lastIndexOf(">", accessTokenIndex)
      ? "element"
      : "text";
const tokenScriptStart = exposesAccessToken ? trackedHtml.lastIndexOf("<script", accessTokenIndex) : -1;
const tokenScriptEnd = exposesAccessToken ? trackedHtml.indexOf("</script>", accessTokenIndex) : -1;
const tokenScript = tokenScriptStart >= 0 && tokenScriptEnd >= 0
  ? trackedHtml.slice(tokenScriptStart, tokenScriptEnd)
  : "";
const tokenScriptDiagnostics = tokenScript
  ? ` next_flight=${tokenScript.includes("self.__next_f.push")} access_token_field=${/access_token|accessToken/.test(tokenScript)} cookie_name=${tokenScript.includes("clothes_order_access")} order_number_field=${tokenScript.includes("order_number")} script_chars=${tokenScript.length}`
  : "";
check(
  "tracking page shows real order from cookie without exposing token in HTML",
  trackedPage.status === 200 &&
    hasTrackedOrderNumber &&
    hasTrackedProductName &&
    !exposesAccessToken,
  `page_status=${trackedPage.status} api_status=${tracked.status} order=${hasTrackedOrderNumber} item=${hasTrackedProductName} token_exposed=${exposesAccessToken} context=${tokenContext}${tokenScriptDiagnostics}`
);
const trackedJson = JSON.stringify(trackedBody);
check(
  "tracking API excludes token and customer/private fields",
  tracked.status === 200 &&
    !trackedJson.includes(accessTokenForCheck) &&
    !["access_token", "customer_phone", "delivery_address", "internal_notes", "payment_preference"].some((key) => key in (trackedBody.order ?? {})),
  `status=${tracked.status}`
);

const legacyLink = await smokeFetch(
  `${BASE}/ru/order/track?token=${encodeURIComponent(createdOrder?.access_token ?? "")}`,
  { redirect: "follow" }
);
const legacyHtml = await legacyLink.text();
check(
  "legacy ?token link redirects cleanly without serializing the token",
  legacyLink.status === 200 &&
    new URL(legacyLink.url).pathname === "/ru/order/track" &&
    !legacyLink.url.includes("token=") &&
    !legacyHtml.includes(createdOrder?.access_token ?? "never-match"),
  `final_path=${new URL(legacyLink.url).pathname} token_query=${new URL(legacyLink.url).searchParams.has("token")}`
);

const customerLists = await get("/api/customer/lists");
const customerBody = await customerLists.json();
const customerSetCookie = customerLists.headers.get("set-cookie") ?? "";
check(
  "customer lists API returns real data with httpOnly cookie",
  customerLists.status === 200 &&
    Array.isArray(customerBody.favorites) &&
    customerSetCookie.includes("clothes_customer_key") &&
    customerSetCookie.includes("HttpOnly"),
  `status=${customerLists.status}`
);
const badFavorite = await smokeFetch(`${BASE}/api/customer/favorites`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ productId: "../bad", favorite: true }),
});
check("customer API rejects bad productId -> 400", badFavorite.status === 400, `status=${badFavorite.status}`);

// --- Phase 6: scheduled reservation cleanup ---
const cronPath = "/api/cron/release-expired-reservations";
const cronUnauthorized = await smokeFetch(`${BASE}${cronPath}`);
check(
  "cron cleanup rejects missing secret -> 401",
  cronUnauthorized.status === 401 &&
    (cronUnauthorized.headers.get("cache-control") ?? "").includes("no-store"),
  `status=${cronUnauthorized.status}`
);
const cronSecret = process.env.CRON_SECRET;
if (cronSecret) {
  const cronAuthorized = await smokeFetch(`${BASE}${cronPath}`, {
    headers: { authorization: `Bearer ${cronSecret}` },
  });
  const cronBody = await cronAuthorized.json();
  check(
    "cron cleanup runs with bearer secret",
    cronAuthorized.status === 200 &&
      cronBody.ok === true &&
      typeof cronBody.released === "number" &&
      (cronAuthorized.headers.get("cache-control") ?? "").includes("no-store"),
    `status=${cronAuthorized.status}`
  );
} else {
  console.log("  SKIP  cron cleanup with secret (CRON_SECRET not set for smoke run)");
}

printSmokeHttpSummary("Storefront");
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
