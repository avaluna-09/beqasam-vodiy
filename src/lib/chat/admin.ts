import "server-only";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { getAdminRole } from "@/lib/admin/auth";
import { roleCan } from "@/lib/admin/permissions";
import { isDemoStorageAllowed } from "@/lib/db";
import { brandConfig } from "@/lib/brand/config";
import { getChatStore } from "./store";

export interface AdminChatIdentity {
  userId: string;
  displayName: string;
}

/** Returns the authorized seller identity, or null for unauthenticated requests. */
export async function getAdminChatIdentity(): Promise<AdminChatIdentity | null> {
  // Chats are the one capability every staff role may have. The check is
  // server-side so an owner/manager/seller matrix change cannot be bypassed
  // by calling an admin chat API directly.
  if (!roleCan(await getAdminRole(), "chats")) return null;

  if (isDemoStorageAllowed()) {
    return { userId: "demo-operator", displayName: `${brandConfig.name} · demo` };
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Component — cookies are refreshed by middleware instead.
          }
        },
      },
    }
  );
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;

  const chat = getChatStore();
  const operators = await chat.listOperators();
  const existing = operators.find((o) => o.userId === user.id);
  if (existing) return { userId: existing.userId, displayName: existing.displayName };

  const identity: AdminChatIdentity = {
    userId: user.id,
    displayName: user.email?.split("@")[0] || `${brandConfig.name} · demo`,
  };
  try {
    await chat.upsertOperator({ ...identity, isActive: true });
  } catch {
    // The admin may not be registered as a seller yet; still allow replying.
  }
  return identity;
}
