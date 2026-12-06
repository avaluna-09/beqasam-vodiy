import { pathToFileURL } from "node:url";

const REQUIRED_SUPABASE = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

const SECRET_NAMES = ["SESSION_SECRET", "CRON_SECRET"];
const PLACEHOLDER = /^(?:<|\$\{|your[-_ ]|example[-_ ]|placeholder|change[-_ ]?me|replace[-_ ]?me)/i;

export function inspectProductionEnvironment(env = process.env) {
  const issues = [];
  const required = [...REQUIRED_SUPABASE, ...SECRET_NAMES];

  for (const name of required) {
    const value = env[name]?.trim() ?? "";
    if (!value) {
      issues.push(`${name}: missing`);
    } else if (PLACEHOLDER.test(value)) {
      issues.push(`${name}: placeholder`);
    } else if (SECRET_NAMES.includes(name) && value.length < 16) {
      issues.push(`${name}: must be at least 16 characters`);
    }
  }

  const urlValue = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (urlValue && !issues.some((issue) => issue.startsWith("NEXT_PUBLIC_SUPABASE_URL:"))) {
    try {
      const url = new URL(urlValue);
      if (url.protocol !== "https:") issues.push("NEXT_PUBLIC_SUPABASE_URL: HTTPS required");
    } catch {
      issues.push("NEXT_PUBLIC_SUPABASE_URL: invalid URL");
    }
  }

  if (env.ADMIN_DEMO_PASSWORD?.trim()) {
    issues.push("ADMIN_DEMO_PASSWORD: must be unset in production");
  }

  return issues;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const issues = inspectProductionEnvironment();
  if (issues.length) {
    console.error("Production readiness: BLOCKED");
    for (const issue of issues) console.error(`- ${issue}`);
    console.error("Environment values were not printed.");
    process.exitCode = 1;
  } else {
    console.log("Production readiness: PASS. Environment values were not printed.");
  }
}
