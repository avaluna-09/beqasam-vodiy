import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Default to the clearly labeled file-backed demo repository. Passing
// `--supabase` keeps the values from .env.local and uses Supabase instead.
const useSupabase = process.argv.includes("--supabase");
if (useSupabase) {
  process.argv.splice(process.argv.indexOf("--supabase"), 1);
} else {
  // Define the keys as empty strings: Next's env loader does not overwrite
  // already-defined process.env entries, so .env.local cannot re-enable
  // Supabase accidentally during a quick local launch.
  process.env.NEXT_PUBLIC_SUPABASE_URL = "";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "";

  const tempRoot = process.env.TEMP || process.env.TMP || path.join(root, ".data");
  process.env.DEMO_DATA_DIR ||= path.join(tempRoot, "opencode", "clothes-demo-data");
  process.env.CRON_SECRET ||= "local-demo-cron-secret";
}

process.chdir(root);
require(path.join(root, "node_modules", "next", "dist", "bin", "next"));
