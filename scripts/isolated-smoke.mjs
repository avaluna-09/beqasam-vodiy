import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = path.join(projectRoot, ".data");
const rounds = Number.parseInt(process.env.ISOLATED_SMOKE_ROUNDS ?? "2", 10);
const startupTimeoutMs = 300_000;

if (!Number.isInteger(rounds) || rounds < 1 || rounds > 3) {
  throw new Error("ISOLATED_SMOKE_ROUNDS must be between 1 and 3");
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getFreePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const address = probe.address();
  if (!address || typeof address === "string") throw new Error("Could not allocate a local test port");
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

function runNpmScript(name, baseUrl, env) {
  return new Promise((resolve) => {
    const child = spawn(
      process.platform === "win32" ? "npm.cmd" : "npm",
      ["run", name, "--", baseUrl],
      {
        cwd: projectRoot,
        env,
        shell: process.platform === "win32",
        stdio: "inherit",
        windowsHide: true,
      }
    );
    child.once("error", (error) => {
      console.error(`${name} could not start: ${error.message}`);
      resolve(1);
    });
    child.once("close", (code) => {
      console.log(`${name} exited with code ${code}`);
      resolve(code ?? 1);
    });
  });
}

async function waitUntilReady(server, baseUrl) {
  const deadline = Date.now() + startupTimeoutMs;
  let lastStatus = "no response";
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Next.js exited early with code ${server.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/ru`, {
        redirect: "manual",
        signal: AbortSignal.timeout(150_000),
      });
      lastStatus = String(response.status);
      if (response.status === 200) {
        await response.arrayBuffer();
        return;
      }
      await response.body?.cancel();
    } catch (error) {
      lastStatus = error instanceof Error ? error.name : "request error";
    }
    await pause(1000);
  }
  throw new Error(`Next.js did not become ready within ${startupTimeoutMs / 1000}s (last status: ${lastStatus})`);
}

async function stopServer(server) {
  if (!server.pid || server.exitCode !== null) return;
  if (process.platform === "win32") {
    const result = spawnSync("taskkill.exe", ["/PID", String(server.pid), "/T", "/F"], {
      encoding: "utf8",
      windowsHide: true,
    });
    if (result.status !== 0 && server.exitCode === null) server.kill("SIGTERM");
  } else {
    server.kill("SIGTERM");
  }
  await Promise.race([
    new Promise((resolve) => server.once("exit", resolve)),
    pause(5000),
  ]);
}

function printServerDiagnostics(logPath, secrets) {
  if (!fs.existsSync(logPath)) return;
  let log = fs.readFileSync(logPath, "utf8");
  for (const secret of secrets) log = log.split(secret).join("[REDACTED]");
  const tail = log.split(/\r?\n/).filter(Boolean).slice(-40);
  if (tail.length) console.error(`--- sanitized Next.js log tail ---\n${tail.join("\n")}`);
}

async function runRound(index) {
  fs.mkdirSync(dataRoot, { recursive: true });
  const runRoot = fs.mkdtempSync(path.join(dataRoot, "isolated-smoke-"));
  const demoDataDir = path.join(runRoot, "demo");
  const logPath = path.join(runRoot, "next-dev.log");
  fs.mkdirSync(demoDataDir, { recursive: true });
  const logFd = fs.openSync(logPath, "a");
  const sessionSecret = crypto.randomBytes(32).toString("base64url");
  const cronSecret = crypto.randomBytes(32).toString("base64url");
  const secrets = [sessionSecret, cronSecret];
  const env = { ...process.env };

  for (const name of [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SESSION_SECRET",
    "CRON_SECRET",
    "ADMIN_DEMO_PASSWORD",
    "TELEGRAM_BOT_TOKEN",
    "CHAT_OTP_SECRET",
    "CHAT_OTP_WEBHOOK_URL",
    "CHAT_OTP_WEBHOOK_TOKEN",
    "NEXT_PHASE",
  ]) delete env[name];

  Object.assign(env, {
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_SUPABASE_URL: "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    SUPABASE_SERVICE_ROLE_KEY: "",
    SESSION_SECRET: sessionSecret,
    CRON_SECRET: cronSecret,
    ADMIN_DEMO_PASSWORD: "",
    TELEGRAM_BOT_TOKEN: "",
    CHAT_OTP_SECRET: "",
    CHAT_OTP_WEBHOOK_URL: "",
    CHAT_OTP_WEBHOOK_TOKEN: "",
    DEMO_DATA_DIR: demoDataDir,
    SMOKE_AUTH_MODE: "development",
  });

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const nextCli = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextCli, "dev", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: projectRoot,
    env,
    stdio: ["ignore", logFd, logFd],
    windowsHide: true,
  });

  console.log(`\n=== Clean isolated smoke run ${index} ===`);
  console.log(`Local server: ${baseUrl}`);
  let failed = false;
  try {
    await waitUntilReady(server, baseUrl);
    if (!fs.existsSync(path.join(demoDataDir, "demo-db.json"))) {
      throw new Error("The isolated demo database was not initialized by the ready server");
    }
    for (const name of ["smoke", "smoke:chat"]) {
      const code = await runNpmScript(name, baseUrl, env);
      if (code !== 0) failed = true;
    }
  } catch (error) {
    failed = true;
    console.error(`Isolated smoke run ${index} failed: ${error instanceof Error ? error.message : String(error)}`);
    printServerDiagnostics(logPath, secrets);
  } finally {
    await stopServer(server);
    fs.closeSync(logFd);
    const resolvedRoot = path.resolve(runRoot);
    const resolvedDataRoot = path.resolve(dataRoot) + path.sep;
    if (!resolvedRoot.startsWith(resolvedDataRoot)) {
      throw new Error("Refusing to remove a path outside this project's .data directory");
    }
    fs.rmSync(resolvedRoot, { recursive: true, force: true });
  }
  return failed;
}

let failed = false;
for (let round = 1; round <= rounds; round += 1) {
  const roundFailed = await runRound(round);
  console.log(`Isolated smoke run ${round} result: ${roundFailed ? "FAIL" : "PASS"}`);
  if (roundFailed) failed = true;
}

console.log(`\nIsolated smoke rounds: ${rounds}; status: ${failed ? "FAIL" : "PASS"}`);
process.exitCode = failed ? 1 : 0;
