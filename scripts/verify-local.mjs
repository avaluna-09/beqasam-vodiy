import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { sanitizeDiagnostic } from "./smoke-http.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = path.join(projectRoot, ".data");
const resultRoot = path.join(dataRoot, "verify-local-results");
const failureRoot = path.join(dataRoot, "verify-local-failures");
const listenerTimeoutMs = 60_000;
const firstCompileTimeoutMs = 120_000;
const precompileTimeoutMs = 240_000;
const precompileRequestTimeoutMs = 60_000;
const smokeRequestTimeoutMs = 60_000;
const smokeProcessTimeoutMs = 12 * 60_000;
const shutdownTimeoutMs = 15_000;
const portReleaseTimeoutMs = 10_000;
const maxCapturedOutputChars = 1_500_000;

const requiredScripts = [
  "scripts/smoke-test.mjs",
  "scripts/chat-smoke.mjs",
  "node_modules/next/dist/bin/next",
];

function samePath(left, right) {
  const normalize = (value) => path.resolve(value).replaceAll("/", "\\").toLowerCase();
  return normalize(left) === normalize(right);
}

function assertInside(parent, target) {
  const relative = path.relative(path.resolve(parent), path.resolve(target));
  if (!relative || relative === "." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("Refusing an operation outside its dedicated verification directory");
  }
}

function makeRunId() {
  const stamp = new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
  return `${stamp}-${crypto.randomUUID().slice(0, 8)}`;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      if (!address || typeof address === "string") {
        probe.close(() => reject(new Error("Could not allocate a local test port")));
        return;
      }
      const port = address.port;
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function connectResult(port, timeoutMs = 300) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (connected) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(connected);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.connect(port, "127.0.0.1");
  });
}

async function waitForChildExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return true;
  return new Promise((resolve) => {
    let settled = false;
    let timer;
    const onExit = () => finish(true);
    const onError = () => finish(true);
    const finish = (exited) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.removeListener("exit", onExit);
      child.removeListener("error", onError);
      resolve(exited);
    };

    child.once("exit", onExit);
    child.once("error", onError);
    timer = setTimeout(() => finish(false), timeoutMs);
    if (child.exitCode !== null || child.signalCode !== null) finish(true);
  });
}

async function stopOwnedProcessTree(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) {
    return { exited: true, method: "already-exited" };
  }

  let method = "process-signal";
  if (process.platform === "win32") {
    method = "taskkill-owned-tree";
    const result = spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
      encoding: "utf8",
      windowsHide: true,
      stdio: "ignore",
    });
    if (result.status !== 0 && child.exitCode === null && child.signalCode === null) {
      try { child.kill("SIGTERM"); } catch { /* already exited */ }
    }
  } else {
    try { child.kill("SIGTERM"); } catch { /* already exited */ }
  }

  let exited = await waitForChildExit(child, shutdownTimeoutMs);
  if (!exited && process.platform !== "win32") {
    method = "process-sigkill";
    try { child.kill("SIGKILL"); } catch { /* already exited */ }
    exited = await waitForChildExit(child, 5000);
  }
  return { exited, method };
}

async function waitForPortRelease(port) {
  const deadline = Date.now() + portReleaseTimeoutMs;
  while (Date.now() < deadline) {
    if (!(await connectResult(port, 300))) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

function safeRelativePath(filePath) {
  return path.relative(projectRoot, filePath).replaceAll("\\", "/") || ".";
}

function stripProxyEnvironment(env) {
  for (const name of ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"]) {
    delete env[name];
  }
  env.NO_PROXY = "127.0.0.1,localhost";
  env.no_proxy = env.NO_PROXY;
}

function createIsolatedEnvironment(demoDataDir, baseUrl, secrets) {
  const env = { ...process.env };
  const namesToClear = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SESSION_SECRET",
    "CRON_SECRET",
    "CHAT_OTP_SECRET",
    "CHAT_OTP_WEBHOOK_URL",
    "CHAT_OTP_WEBHOOK_TOKEN",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
    "ADMIN_DEMO_PASSWORD",
    "NEXT_PHASE",
    "NEXT_RUNTIME",
    "VERCEL",
    "NODE_OPTIONS",
    "PORT",
    "HOST",
    "SUPABASE_DB_URL",
    "DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_URL_NON_POOLING",
  ];
  for (const name of namesToClear) delete env[name];

  Object.assign(env, {
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_SUPABASE_URL: "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
    SUPABASE_URL: "",
    SUPABASE_ANON_KEY: "",
    SUPABASE_DB_URL: "",
    DATABASE_URL: "",
    POSTGRES_URL: "",
    POSTGRES_URL_NON_POOLING: "",
    SESSION_SECRET: secrets.session,
    CRON_SECRET: secrets.cron,
    CHAT_OTP_SECRET: secrets.otp,
    CHAT_OTP_WEBHOOK_URL: "",
    CHAT_OTP_WEBHOOK_TOKEN: "",
    TELEGRAM_BOT_TOKEN: "",
    TELEGRAM_CHAT_ID: "",
    ADMIN_DEMO_PASSWORD: "",
    DEMO_DATA_DIR: demoDataDir,
    NEXT_PUBLIC_SITE_URL: baseUrl,
    SMOKE_AUTH_MODE: "development",
    SMOKE_HTTP_TIMEOUT_MS: String(smokeRequestTimeoutMs),
    LOCAL_VERIFY_SUPABASE_DISABLED: "1",
  });
  stripProxyEnvironment(env);

  for (const name of [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_DB_URL",
    "DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_URL_NON_POOLING",
  ]) {
    if (env[name]?.trim()) throw new Error(`Refusing local verification: ${name} is configured in the child environment`);
  }
  return env;
}

function expectedStatus(status, expected) {
  if (Array.isArray(expected)) return expected.includes(status);
  if (typeof expected === "function") return expected(status);
  return status === expected;
}

const precompileProbes = [
  { label: "product page", method: "GET", route: "/ru/product/silk-slip-dress", expected: 200 },
  { label: "admin chats page gate", method: "GET", route: "/admin/chats", expected: (s) => s >= 300 && s < 400 },
  { label: "chat state API", method: "GET", route: "/api/chat/state", expected: 200 },
  { label: "chat events authorization gate", method: "GET", route: "/api/chat/events", expected: 401 },
  { label: "admin events authorization gate", method: "GET", route: "/api/admin/chats/events", expected: 401 },
  { label: "admin chat list authorization gate", method: "GET", route: "/api/admin/chats", expected: 401 },
  { label: "chat thread validation", method: "POST", route: "/api/chat/threads", body: {}, expected: 400 },
  { label: "chat message authorization gate", method: "POST", route: "/api/chat/messages", expected: 401 },
  { label: "chat product authorization gate", method: "POST", route: "/api/chat/product", expected: 401 },
  { label: "OTP request validation", method: "POST", route: "/api/chat/otp/request", body: {}, expected: 400 },
  { label: "OTP verify validation", method: "POST", route: "/api/chat/otp/verify", body: {}, expected: 400 },
  { label: "cart validation handler", method: "POST", route: "/api/cart/validate", body: {}, expected: 400 },
  { label: "checkout validation handler", method: "POST", route: "/api/checkout", body: {}, expected: 400 },
  { label: "tracking token exchange handler", method: "POST", route: "/api/order/track-access", body: {}, expected: 400 },
  { label: "tracking data API", method: "GET", route: "/api/order/track", expected: 200 },
  { label: "cron authorization gate", method: "GET", route: "/api/cron/release-expired-reservations", expected: 401 },
];

async function precompileRoute(baseUrl, probe, precompileIp, timeoutMs) {
  const headers = { "x-forwarded-for": precompileIp, accept: "*/*" };
  const init = { method: probe.method, redirect: "manual", headers };
  if (probe.body !== undefined) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(probe.body);
  }
  try {
    const response = await fetch(`${baseUrl}${probe.route}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
    await response.arrayBuffer();
    return response.status;
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "RequestError";
    throw new Error(`Precompile ${probe.method} ${probe.route} did not finish within ${timeoutMs / 1000}s (${errorName})`);
  }
}

async function waitForListening(server, port, serverLogPath) {
  const started = Date.now();
  const deadline = started + listenerTimeoutMs;
  while (Date.now() < deadline) {
    if (server.__startupError) {
      throw new Error(`Next.js could not start (${server.__startupError.name})`);
    }
    if (server.exitCode !== null || server.signalCode !== null) {
      throw new Error(`Next.js exited before listening (code=${server.exitCode ?? "signal"})`);
    }
    const log = fs.existsSync(serverLogPath) ? fs.readFileSync(serverLogPath, "utf8") : "";
    const reportedPorts = [...log.matchAll(/(?:Local|Network):\s+https?:\/\/[^\s:]+:(\d+)/g)].map((m) => Number(m[1]));
    const wrongPort = reportedPorts.find((reported) => reported !== port);
    if (wrongPort) throw new Error(`Next.js selected unexpected port ${wrongPort}; requested ${port}`);
    if (/EADDRINUSE|Port \d+ is in use/i.test(log)) throw new Error("The selected local port is already in use");
    const nextReady = /Ready in\s+\d/.test(log);
    if (reportedPorts.includes(port) && nextReady && await connectResult(port, 300)) {
      return Date.now() - started;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Next.js did not bind the selected port within ${listenerTimeoutMs / 1000}s`);
}

async function fetchHtmlReady(baseUrl) {
  const started = Date.now();
  try {
    const response = await fetch(`${baseUrl}/ru`, {
      redirect: "manual",
      headers: { accept: "text/html", "cache-control": "no-cache" },
      signal: AbortSignal.timeout(firstCompileTimeoutMs),
    });
    const html = await response.text();
    if (response.status !== 200 || html.length < 1000) {
      throw new Error(`HTTP ${response.status}, ${Buffer.byteLength(html)} response bytes`);
    }
    return { durationMs: Date.now() - started, responseBytes: Buffer.byteLength(html) };
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "RequestError";
    const detail = error instanceof Error && error.name !== "AbortError" && error.name !== "TimeoutError"
      ? `: ${error.message}`
      : "";
    throw new Error(`Initial /ru compile+response did not finish within ${firstCompileTimeoutMs / 1000}s (${errorName})${detail}`);
  }
}

async function warmPageAndApi(baseUrl) {
  const pageTimings = [];
  for (let i = 0; i < 3; i += 1) {
    const started = Date.now();
    const response = await fetch(`${baseUrl}/ru`, {
      headers: { accept: "text/html", "cache-control": "no-cache" },
      signal: AbortSignal.timeout(smokeRequestTimeoutMs),
    });
    await response.arrayBuffer();
    if (!response.ok) throw new Error(`Repeated storefront reload failed (status=${response.status})`);
    pageTimings.push(Date.now() - started);
  }

  const apiTimings = [];
  for (let i = 0; i < 3; i += 1) {
    const started = Date.now();
    const response = await fetch(`${baseUrl}/api/chat/state`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(smokeRequestTimeoutMs),
    });
    await response.arrayBuffer();
    if (!response.ok) throw new Error(`Repeated chat state API failed (status=${response.status})`);
    apiTimings.push(Date.now() - started);
  }
  return { pageTimings, apiTimings };
}

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? null;
}

function systemSnapshot() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    const times = cpu.times;
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { idle, total, freeMb: Math.round(os.freemem() / 1_048_576) };
}

function availableDiskBytes() {
  try {
    const stats = fs.statfsSync(projectRoot);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch {
    return null;
  }
}

function parseSmokeOutput(output) {
  const matches = [...output.matchAll(/(\d+)\s+passed,\s+(\d+)\s+failed/g)];
  const last = matches.at(-1);
  const http = output.match(/HTTP headers: requests=(\d+), p50=(\d+) ms, p95=(\d+) ms, max=(\d+) ms/);
  return {
    passed: last ? Number(last[1]) : null,
    failed: last ? Number(last[2]) : null,
    http: http ? { requests: Number(http[1]), p50Ms: Number(http[2]), p95Ms: Number(http[3]), maxMs: Number(http[4]) } : null,
    cronAuthorizedPass: output.includes("PASS  cron cleanup runs with bearer secret"),
  };
}

async function runSmokeProcess(scriptName, baseUrl, env, label) {
  const scriptPath = path.join(projectRoot, "scripts", scriptName);
  const started = Date.now();
  const child = spawn(process.execPath, [scriptPath, baseUrl], {
    cwd: projectRoot,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let output = "";
  let stdoutPending = "";
  let stderrPending = "";
  let timedOut = false;

  const emit = (text, streamName) => {
    const safe = sanitizeDiagnostic(text, [env.SESSION_SECRET, env.CRON_SECRET, env.CHAT_OTP_SECRET]);
    if (output.length < maxCapturedOutputChars) output += `${safe}\n`;
    if (safe) console.log(safe);
    if (streamName === "stderr" && safe && !safe.includes("HTTP ERROR")) {
      // stderr is included in the same redacted transcript for diagnostics.
    }
  };
  const consume = (chunk, streamName) => {
    if (streamName === "stdout") stdoutPending += chunk.toString("utf8");
    else stderrPending += chunk.toString("utf8");
    const target = streamName === "stdout" ? "stdoutPending" : "stderrPending";
    let pending = streamName === "stdout" ? stdoutPending : stderrPending;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? "";
    for (const line of lines) emit(line, streamName);
    if (streamName === "stdout") stdoutPending = pending;
    else stderrPending = pending;
  };
  child.stdout.on("data", (chunk) => consume(chunk, "stdout"));
  child.stderr.on("data", (chunk) => consume(chunk, "stderr"));
  child.once("error", (error) => emit(`${label} failed to start (${error.name})`, "stderr"));

  const timer = setTimeout(() => {
    timedOut = true;
    console.error(`${label} exceeded the ${smokeProcessTimeoutMs / 60_000} minute process limit; stopping only its child process tree`);
    void stopOwnedProcessTree(child);
  }, smokeProcessTimeoutMs);
  const close = await new Promise((resolve) => child.once("close", (code, signal) => resolve({ code, signal })));
  clearTimeout(timer);
  if (stdoutPending) emit(stdoutPending, "stdout");
  if (stderrPending) emit(stderrPending, "stderr");

  return {
    exitCode: close.code,
    signal: close.signal,
    timedOut,
    durationMs: Date.now() - started,
    diagnosticTail: output.split(/\r?\n/).filter(Boolean).slice(-80),
    ...parseSmokeOutput(output),
  };
}

async function run() {
  if (!samePath(process.cwd(), projectRoot)) {
    throw new Error(`Run from the project root: ${safeRelativePath(projectRoot)}`);
  }
  const gitRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: projectRoot,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  if (!samePath(gitRoot, projectRoot)) throw new Error("Git repository root does not match the project root");
  const devLockPath = path.join(projectRoot, ".next", "dev", "lock");
  if (fs.existsSync(devLockPath)) {
    throw new Error("A Next.js development lock already exists; refusing to start alongside another or stale dev server");
  }
  for (const relative of requiredScripts) {
    if (!fs.existsSync(path.join(projectRoot, relative))) throw new Error(`Required local file is missing: ${relative}`);
  }

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const secrets = {
    session: crypto.randomBytes(32).toString("base64url"),
    cron: crypto.randomBytes(32).toString("base64url"),
    otp: crypto.randomBytes(32).toString("base64url"),
  };
  const runId = makeRunId();
  fs.mkdirSync(dataRoot, { recursive: true });
  const runRoot = fs.mkdtempSync(path.join(dataRoot, `verify-local-${runId}-`));
  const demoDataDir = path.join(runRoot, "demo");
  const serverLogPath = path.join(runRoot, "next-dev.log");
  fs.mkdirSync(demoDataDir, { recursive: true });
  const env = createIsolatedEnvironment(demoDataDir, baseUrl, secrets);
  const childHasNoSupabase = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "SUPABASE_DB_URL",
    "DATABASE_URL",
    "POSTGRES_URL",
    "POSTGRES_URL_NON_POOLING",
  ].every((name) => !env[name]?.trim());
  if (!childHasNoSupabase) throw new Error("Supabase variables were not cleared from the child environment");
  const branch = execFileSync("git", ["branch", "--show-current"], {
    cwd: projectRoot,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
  const head = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    cwd: projectRoot,
    encoding: "utf8",
    windowsHide: true,
  }).trim();

  const logFd = fs.openSync(serverLogPath, "a");

  const nextCli = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");
  let server = null;
  let serverExited = false;
  let portReleased = false;
  let failed = false;
  let failureMessage = null;
  const metrics = {
    runId,
    createdAt: new Date().toISOString(),
    gitRoot: safeRelativePath(gitRoot),
    branch,
    head,
    port,
    supabaseDisabled: childHasNoSupabase,
    inheritedSupabaseVariableNames: [
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "SUPABASE_URL",
      "SUPABASE_ANON_KEY",
      "SUPABASE_DB_URL",
      "DATABASE_URL",
      "POSTGRES_URL",
      "POSTGRES_URL_NON_POOLING",
    ].filter((name) => Boolean(process.env[name]?.trim())),
    dataDirIsolated: safeRelativePath(demoDataDir),
    memoryStartMbFree: Math.round(os.freemem() / 1_048_576),
    diskFreeStartBytes: availableDiskBytes(),
  };

  console.log(`\n=== Local verification ${runId} ===`);
  console.log(`Root: ${safeRelativePath(projectRoot)}; loopback: ${baseUrl}`);
  console.log(`Supabase: disabled in child; demo data: ${safeRelativePath(demoDataDir)}`);
  console.log("Server, storefront smoke and chat smoke use the same per-run secrets and isolated demo data directory.");

  let lastSystemSnapshot = systemSnapshot();
  const systemCpuSamples = [];
  let memoryMinimumFreeMb = metrics.memoryStartMbFree;
  const resourceTimer = setInterval(() => {
    const current = systemSnapshot();
    memoryMinimumFreeMb = Math.min(memoryMinimumFreeMb, current.freeMb);
    const totalDelta = current.total - lastSystemSnapshot.total;
    const idleDelta = current.idle - lastSystemSnapshot.idle;
    if (totalDelta > 0) {
      systemCpuSamples.push(Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100))));
    }
    lastSystemSnapshot = current;
  }, 1000);

  try {
    const serverStartedAt = Date.now();
    server = spawn(process.execPath, [nextCli, "dev", "--turbo", "-H", "127.0.0.1", "-p", String(port)], {
      cwd: projectRoot,
      env,
      stdio: ["ignore", logFd, logFd],
      windowsHide: true,
    });
    server.once("error", (error) => { server.__startupError = error; });
    const listenerWaitMs = await waitForListening(server, port, serverLogPath);
    metrics.serverSpawnToListenerMs = Date.now() - serverStartedAt;
    metrics.listenerProbeWaitMs = listenerWaitMs;

    const firstPage = await fetchHtmlReady(baseUrl);
    metrics.initialRouteCompileMs = firstPage.durationMs;
    metrics.initialRouteBytes = firstPage.responseBytes;
    if (!fs.existsSync(path.join(demoDataDir, "demo-db.json"))) {
      throw new Error("The ready local server did not initialize the isolated demo store");
    }
    metrics.demoDatabaseInitialized = true;

    console.log(`Server listener: ${metrics.serverSpawnToListenerMs} ms; first /ru compile+response: ${metrics.initialRouteCompileMs} ms`);
    const warmStartedAt = Date.now();
    const precompileResults = [];
    const precompileIp = "198.51.100.27";
    for (const probe of precompileProbes) {
      const remainingMs = precompileTimeoutMs - (Date.now() - warmStartedAt);
      if (remainingMs <= 0) {
        throw new Error(`Precompilation exceeded its ${precompileTimeoutMs / 1000}s limit`);
      }
      const started = Date.now();
      const timeoutMs = Math.min(precompileRequestTimeoutMs, remainingMs);
      const status = await precompileRoute(baseUrl, probe, precompileIp, timeoutMs);
      const durationMs = Date.now() - started;
      if (!expectedStatus(status, probe.expected)) {
        throw new Error(`Precompile probe '${probe.label}' returned HTTP ${status}`);
      }
      precompileResults.push({ label: probe.label, status, durationMs });
      console.log(`Precompiled ${probe.label}: HTTP ${status} in ${durationMs} ms`);
    }
    metrics.precompile = {
      count: precompileResults.length,
      durationMs: Date.now() - warmStartedAt,
      probes: precompileResults,
    };

    const repeatedTimings = await warmPageAndApi(baseUrl);
    metrics.repeatPageMs = {
      p50: percentile(repeatedTimings.pageTimings, 0.5),
      p95: percentile(repeatedTimings.pageTimings, 0.95),
      max: Math.max(...repeatedTimings.pageTimings),
    };
    metrics.apiHeaderResponseMs = {
      route: "/api/chat/state",
      p50: percentile(repeatedTimings.apiTimings, 0.5),
      p95: percentile(repeatedTimings.apiTimings, 0.95),
      max: Math.max(...repeatedTimings.apiTimings),
    };
    console.log(`Warm /ru reloads: p50=${metrics.repeatPageMs.p50} ms, p95=${metrics.repeatPageMs.p95} ms, max=${metrics.repeatPageMs.max} ms`);
    console.log(`Warm /api/chat/state: p50=${metrics.apiHeaderResponseMs.p50} ms, p95=${metrics.apiHeaderResponseMs.p95} ms, max=${metrics.apiHeaderResponseMs.max} ms`);

    const storefrontStartedAt = Date.now();
    metrics.storefront = await runSmokeProcess("smoke-test.mjs", baseUrl, env, "Storefront smoke");
    metrics.storefront.durationMs = Date.now() - storefrontStartedAt;
    metrics.storefront.pass =
      metrics.storefront.exitCode === 0 &&
      !metrics.storefront.timedOut &&
      metrics.storefront.passed >= 48 &&
      metrics.storefront.failed === 0 &&
      metrics.storefront.cronAuthorizedPass;
    if (!metrics.storefront.pass) throw new Error("Storefront smoke did not meet the 48+ pass / CRON / exit-code criteria");

    const chatStartedAt = Date.now();
    metrics.chat = await runSmokeProcess("chat-smoke.mjs", baseUrl, env, "Chat smoke");
    metrics.chat.durationMs = Date.now() - chatStartedAt;
    metrics.chat.pass =
      metrics.chat.exitCode === 0 &&
      !metrics.chat.timedOut &&
      metrics.chat.passed >= 26 &&
      metrics.chat.failed === 0;
    if (!metrics.chat.pass) throw new Error("Chat smoke did not meet the 26+ pass / exit-code criteria");

    metrics.status = "PASS";
  } catch (error) {
    failed = true;
    failureMessage = sanitizeDiagnostic(error instanceof Error ? error.message : String(error), Object.values(secrets));
    metrics.status = "FAIL";
    metrics.failure = failureMessage;
    console.error(`Local verification failed: ${failureMessage}`);
  } finally {
    clearInterval(resourceTimer);
    if (server) {
      const stopped = await stopOwnedProcessTree(server);
      serverExited = stopped.exited;
      metrics.serverStopMethod = stopped.method;
      metrics.serverExited = serverExited;
      portReleased = serverExited ? await waitForPortRelease(port) : false;
      metrics.portReleased = portReleased;
      if (!serverExited || !portReleased) {
        failed = true;
        metrics.status = "FAIL";
        const reason = !serverExited ? "owned Next.js process tree did not exit" : "selected port is still open after server shutdown";
        failureMessage = [failureMessage, reason].filter(Boolean).join("; ");
        metrics.failure = sanitizeDiagnostic(failureMessage, Object.values(secrets));
        console.error(`Cleanup verification failed: ${reason}; no unrelated process was stopped`);
      }
    }
    fs.closeSync(logFd);
    metrics.memoryEndMbFree = Math.round(os.freemem() / 1_048_576);
    metrics.memoryMinimumFreeMb = memoryMinimumFreeMb;
    metrics.systemCpuSamples = systemCpuSamples.length;
    metrics.systemCpuAveragePercent = systemCpuSamples.length
      ? Math.round(systemCpuSamples.reduce((sum, value) => sum + value, 0) / systemCpuSamples.length)
      : null;
    metrics.systemCpuPeakPercent = systemCpuSamples.length ? Math.max(...systemCpuSamples) : null;
    metrics.diskFreeEndBytes = availableDiskBytes();
    metrics.serverLogBytes = fs.existsSync(serverLogPath) ? fs.statSync(serverLogPath).size : 0;
  }

  if (!failed) {
    delete metrics.storefront?.diagnosticTail;
    delete metrics.chat?.diagnosticTail;
  }

  fs.mkdirSync(resultRoot, { recursive: true });
  fs.mkdirSync(failureRoot, { recursive: true });
  const resultPath = path.join(resultRoot, `${runId}.json`);
  metrics.resultFile = safeRelativePath(resultPath);

  if (failed) {
    let rawServerLog = fs.existsSync(serverLogPath) ? fs.readFileSync(serverLogPath, "utf8") : "";
    const safeServerLog = sanitizeDiagnostic(rawServerLog, Object.values(secrets));
    const diagnosticsPath = path.join(failureRoot, `${runId}.log`);
    const diagnostics = [
      `Run: ${runId}`,
      `Status: ${metrics.status}`,
      `Failure: ${sanitizeDiagnostic(failureMessage ?? "unknown", Object.values(secrets))}`,
      "Storefront smoke tail (redacted):",
      ...(metrics.storefront?.diagnosticTail ?? []),
      "Chat smoke tail (redacted):",
      ...(metrics.chat?.diagnosticTail ?? []),
      `Server log (redacted):`,
      safeServerLog.split(/\r?\n/).filter(Boolean).slice(-100).join("\n"),
    ].join("\n");
    assertInside(dataRoot, diagnosticsPath);
    fs.writeFileSync(diagnosticsPath, diagnostics, "utf8");
    metrics.failureLog = safeRelativePath(diagnosticsPath);
    rawServerLog = "";
    console.error(`Sanitized diagnostics saved to ${metrics.failureLog}`);
  }

  const resolvedDataRoot = fs.realpathSync(dataRoot);
  const resolvedRunRoot = fs.realpathSync(runRoot);
  assertInside(resolvedDataRoot, resolvedRunRoot);
  fs.rmSync(resolvedRunRoot, { recursive: true, force: true });
  fs.writeFileSync(resultPath, `${JSON.stringify(metrics, null, 2)}\n`, "utf8");

  console.log(`\nLOCAL VERIFY ${metrics.status}`);
  console.log(`Storefront: ${metrics.storefront?.passed ?? 0} passed, ${metrics.storefront?.failed ?? "not-run"} failed; CRON: ${metrics.storefront?.cronAuthorizedPass ? "PASS" : "NOT-PASSED"}; exit=${metrics.storefront?.exitCode ?? "not-run"}`);
  console.log(`Chat: ${metrics.chat?.passed ?? 0} passed, ${metrics.chat?.failed ?? "not-run"} failed; exit=${metrics.chat?.exitCode ?? "not-run"}`);
  console.log(`Server exited=${serverExited}; port released=${portReleased}; result=${metrics.resultFile}`);
  console.log(`Free RAM: ${metrics.memoryStartMbFree} MB before, ${metrics.memoryEndMbFree} MB after`);

  if (failed) process.exitCode = 1;
}

run().catch((error) => {
  console.error(`verify:local could not start: ${sanitizeDiagnostic(error instanceof Error ? error.message : String(error))}`);
  process.exitCode = 1;
});
