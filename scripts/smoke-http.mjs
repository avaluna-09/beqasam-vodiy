const DEFAULT_TIMEOUT_MS = 60_000;
const SLOW_REQUEST_MS = 2_000;
const measurements = [];

function safeRoute(input) {
  try {
    return new URL(input instanceof Request ? input.url : String(input), "http://127.0.0.1").pathname
      .replace(/\/api\/admin\/chats\/[^/]+/g, "/api/admin/chats/[id]")
      .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "/[id]");
  } catch {
    return "[invalid-url]";
  }
}

export function sanitizeDiagnostic(value, extraSecrets = []) {
  let text = String(value ?? "");
  const secrets = [
    ...["SESSION_SECRET", "CRON_SECRET", "CHAT_OTP_SECRET", "CHAT_OTP_WEBHOOK_TOKEN"].map((name) => process.env[name]),
    ...extraSecrets,
  ];
  for (const secret of secrets) {
    if (secret) text = text.split(secret).join("[REDACTED_SECRET]");
  }
  return text
    .replace(/(authorization\s*[:=]\s*bearer\s+)[^\s,;]+/gi, "$1[REDACTED]")
    .replace(/((?:set-cookie|cookie)\s*[:=]\s*)[^\r\n]*/gi, "$1[REDACTED_COOKIE]")
    .replace(/([?&](?:token|access_token|otp|code|phone|email|password)=)[^&\s]*/gi, "$1[REDACTED]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    .replace(/\+?998[\s().-]*\d(?:[\s().-]*\d){8,}/g, "[REDACTED_PHONE]")
    .replace(/\b\d{6}\b/g, "[REDACTED_OTP]")
    .replace(/\b[a-f0-9]{8}-[a-f0-9-]{27,}\b/gi, "[REDACTED_ID]");
}

export async function smokeFetch(input, init = {}) {
  const method = String(init.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const route = safeRoute(input);
  const timeoutMs = Number.parseInt(process.env.SMOKE_HTTP_TIMEOUT_MS ?? `${DEFAULT_TIMEOUT_MS}`, 10);
  const started = performance.now();
  try {
    const response = await fetch(input, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS),
    });
    const durationMs = Math.round(performance.now() - started);
    measurements.push({ method, route, status: response.status, durationMs });
    if (durationMs >= SLOW_REQUEST_MS) {
      console.log(`  HTTP  ${method} ${route} -> ${response.status} in ${durationMs} ms`);
    }
    return response;
  } catch (error) {
    const durationMs = Math.round(performance.now() - started);
    const errorName = error instanceof Error ? error.name : "RequestError";
    console.error(`  HTTP ERROR ${method} ${route} after ${durationMs} ms (${errorName})`);
    throw new Error(`Smoke HTTP ${method} ${route} failed after ${durationMs} ms (${errorName})`);
  }
}

export function printSmokeHttpSummary(label) {
  if (!measurements.length) return;
  const durations = measurements.map((entry) => entry.durationMs).sort((a, b) => a - b);
  const percentile = (fraction) => durations[Math.max(0, Math.ceil(durations.length * fraction) - 1)];
  console.log(
    `${label} HTTP headers: requests=${durations.length}, p50=${percentile(0.5)} ms, ` +
      `p95=${percentile(0.95)} ms, max=${durations.at(-1)} ms`
  );
}
