import "server-only";
import type { StoreRepository } from "./repository";
import { DemoRepository } from "./demo-store";
import { SupabaseRepository } from "./supabase-store";
import { resolveDataBackend } from "./runtime";

export {
  getDataRuntimeMode,
  getMissingSupabaseVariables,
  getSupabaseServerConfig,
  hasSupabaseServerConfiguration,
  isDemoStorageAllowed,
  isSupabaseConfigured,
  isSupabaseConfigurationError,
  resolveDataBackend,
  SupabaseConfigurationError,
} from "./runtime";
export type { DataRuntimeMode, ResolvedDataBackend, SupabaseServerConfig } from "./runtime";

let repo: StoreRepository | null = null;

/** Server-only repository accessor. */
export function getStore(): StoreRepository {
  if (repo) return repo;
  const backend = resolveDataBackend();
  if (backend.kind === "supabase") {
    repo = new SupabaseRepository(
      backend.config.url,
      backend.config.anonKey,
      backend.config.serviceRoleKey
    );
  } else {
    repo = new DemoRepository();
  }
  return repo;
}

export type { StoreRepository, VariantSnapshot } from "./repository";
