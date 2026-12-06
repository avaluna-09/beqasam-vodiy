import "server-only";
import type { StoreRepository } from "./repository";
import { DemoRepository } from "./demo-store";
import { SupabaseRepository } from "./supabase-store";

let repo: StoreRepository | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

/** Server-only repository accessor. */
export function getStore(): StoreRepository {
  if (repo) return repo;
  if (isSupabaseConfigured()) {
    repo = new SupabaseRepository(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
  } else {
    repo = new DemoRepository();
  }
  return repo;
}

export type { StoreRepository, VariantSnapshot } from "./repository";