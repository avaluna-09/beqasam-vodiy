import "server-only";

export const REQUIRED_SUPABASE_ENV = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

export type DataRuntimeMode = "build" | "development" | "test" | "production";

export interface SupabaseServerConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export type ResolvedDataBackend =
  | { kind: "demo" }
  | { kind: "supabase"; config: SupabaseServerConfig };

/** Configuration errors contain variable names only; never include values. */
export class SupabaseConfigurationError extends Error {
  readonly code = "SUPABASE_CONFIGURATION_UNAVAILABLE";
  readonly status = 503;

  constructor(readonly variables: readonly string[]) {
    super(`Supabase server configuration is required. Check: ${variables.join(", ")}`);
    this.name = "SupabaseConfigurationError";
  }
}

type Environment = Record<string, string | undefined>;

export function getDataRuntimeMode(env: Environment = process.env): DataRuntimeMode {
  if (env.NEXT_PHASE === "phase-production-build") return "build";
  if (env.NODE_ENV === "production") return "production";
  if (env.NODE_ENV === "test") return "test";
  if (env.NODE_ENV === "development") return "development";
  // Unknown runtimes fail closed like production.
  return "production";
}

export function getMissingSupabaseVariables(env: Environment = process.env): string[] {
  return REQUIRED_SUPABASE_ENV.filter((name) => !env[name]?.trim());
}

/** True only when all three server-side Supabase settings are present. */
export function hasSupabaseServerConfiguration(env: Environment = process.env): boolean {
  return getMissingSupabaseVariables(env).length === 0;
}

/**
 * Tests are always isolated from external Supabase even if a developer shell
 * happens to contain credentials. Application runtime code should use this
 * effective check instead of inspecting environment variables directly.
 */
export function isSupabaseConfigured(env: Environment = process.env): boolean {
  const mode = getDataRuntimeMode(env);
  return mode !== "test" && mode !== "build" && hasSupabaseServerConfiguration(env);
}

/** Demo storage is restricted to explicit non-production phases. */
export function isDemoStorageAllowed(env: Environment = process.env): boolean {
  const mode = getDataRuntimeMode(env);
  if (mode === "test" || mode === "build") return true;
  if (mode !== "development") return false;
  return !hasSupabaseServerConfiguration(env);
}

export function getSupabaseServerConfig(env: Environment = process.env): SupabaseServerConfig {
  const missing = getMissingSupabaseVariables(env);
  if (missing.length) throw new SupabaseConfigurationError(missing);

  const urlValue = env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  let parsed: URL;
  try {
    parsed = new URL(urlValue);
  } catch {
    throw new SupabaseConfigurationError(["NEXT_PUBLIC_SUPABASE_URL (invalid URL)"]);
  }
  const mode = getDataRuntimeMode(env);
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    (mode === "production" && parsed.protocol !== "https:")
  ) {
    throw new SupabaseConfigurationError(["NEXT_PUBLIC_SUPABASE_URL (HTTPS required in production)"]);
  }

  return {
    url: urlValue,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY!.trim(),
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
  };
}

/**
 * Resolve a backend without ever falling back in production. A failed
 * Supabase operation is allowed to propagate; this function never catches it
 * or constructs a demo repository as a substitute.
 */
export function resolveDataBackend(env: Environment = process.env): ResolvedDataBackend {
  const mode = getDataRuntimeMode(env);
  if (mode === "test" || mode === "build") return { kind: "demo" };

  if (hasSupabaseServerConfiguration(env)) {
    return { kind: "supabase", config: getSupabaseServerConfig(env) };
  }

  if (mode === "development") return { kind: "demo" };
  throw new SupabaseConfigurationError(getMissingSupabaseVariables(env));
}

export function isSupabaseConfigurationError(error: unknown): error is SupabaseConfigurationError {
  return error instanceof SupabaseConfigurationError;
}
