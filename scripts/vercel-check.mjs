import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Pre-deploy check for Vercel. It only reports whether variables are set —
 * values are never printed or sent anywhere.
 */
const root = process.cwd();
const configured = new Map();

for (const [name, value] of Object.entries(process.env)) {
  configured.set(name, Boolean(value));
}

const envLocal = path.join(root, ".env.local");
if (existsSync(envLocal)) {
  for (const line of readFileSync(envLocal, "utf8").split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, name, rawValue] = match;
    const value = rawValue.trim().replace(/^(['"])(.*)\1$/, "$2").trim();
    // Real environment variables (Vercel/shell) win over stale .env.local values.
    if (!configured.has(name)) configured.set(name, Boolean(value));
  }
}

function isSet(name) {
  return configured.get(name) === true;
}

const required = [
  "NEXT_PUBLIC_SITE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SESSION_SECRET",
  "CRON_SECRET",
];

const optional = [
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
  "CHAT_OTP_WEBHOOK_URL",
  "CHAT_OTP_WEBHOOK_TOKEN",
  "CHAT_OTP_SECRET",
];

const forbidden = [
  "DEMO_DATA_DIR",
  "CLICK_MERCHANT_ID",
  "CLICK_SERVICE_ID",
  "CLICK_SECRET_KEY",
  "CLICK_CALLBACK_URL",
  "PAYME_MERCHANT_ID",
  "PAYME_SECRET_KEY",
  "PAYME_CALLBACK_URL",
];

const problems = [];

console.log("CLOTHES — Vercel readiness check (values are never printed)\n");

console.log("Required variables:");
for (const name of required) {
  const ok = isSet(name);
  console.log(`  ${ok ? "[OK]" : "[MISSING]"} ${name}`);
  if (!ok) problems.push(name);
}

console.log("\nOptional variables:");
for (const name of optional) {
  console.log(`  ${isSet(name) ? "[set]" : "[unset]"} ${name}`);
}

console.log("\nVariables that must be unset on a public deploy:");
for (const name of forbidden) {
  const bad = isSet(name);
  console.log(`  ${bad ? "[SET - REVIEW]" : "[unset]"} ${name}`);
  if (bad && name === "DEMO_DATA_DIR") problems.push(name);
}

console.log("\nRepository files:");
const files = [
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "vercel.json",
  ".vercelignore",
  ".env.example",
  "supabase/migrations/0001_init.sql",
  "supabase/migrations/0002_chat.sql",
  "supabase/migrations/0003_upgrade.sql",
];
for (const file of files) {
  const ok = existsSync(path.join(root, file));
  console.log(`  ${ok ? "[OK]" : "[MISSING]"} ${file}`);
  if (!ok) problems.push(file);
}

console.log("\nManual steps in Supabase (not verifiable from here):");
console.log("  - apply migrations 0001_init.sql, 0002_chat.sql, 0003_upgrade.sql in order");
console.log("  - insert real staff UUIDs into admin_roles and chat_operators");
console.log("  - upload real products, variants, photos, size guides and outfits");
console.log("  - keep Click/Payme disabled until official docs, credentials and callbacks exist");

if (isSet("NEXT_PUBLIC_SITE_URL")) {
  console.log("\nRemember: NEXT_PUBLIC_SITE_URL must be the production HTTPS domain.");
}

if (problems.length > 0) {
  console.error(`\nNot ready: ${problems.length} item(s) need attention.`);
  process.exit(1);
}

console.log("\nLooks ready for a Vercel import. Run `npm run build` once with the same env.");
