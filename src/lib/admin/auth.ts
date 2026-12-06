import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/db";
import { getSessionSecret } from "@/lib/security/secrets";
import {
  normalizeStaffRole,
  roleCan,
  type AdminPermission,
  type StaffRole,
} from "./permissions";

const ADMIN_COOKIE = "clothes_admin_session";

function sign(value: string): string {
  return createHmac("sha256", getSessionSecret()).update(value).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Demo-mode session cookie value. */
export function demoSessionValue(): string {
  return `admin.${sign("admin")}`;
}

export function verifyDemoSession(value: string | undefined): boolean {
  if (!value) return false;
  const expected = demoSessionValue();
  return safeEqual(value, expected);
}

function isProductionEnvironment(): boolean {
  return process.env.NODE_ENV === "production";
}

export function checkDemoPassword(password: string): boolean {
  if (isProductionEnvironment()) return false;
  const configured = process.env.ADMIN_DEMO_PASSWORD;
  if (!configured) return false;
  return safeEqual(password, configured);
}

async function getSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(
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
            // called from a Server Component — safe to ignore
          }
        },
      },
    }
  );
}

/** Returns the signed-in staff role, or null for unauthenticated requests. */
export async function getAdminRole(): Promise<StaffRole | null> {
  const cookieStore = await cookies();
  if (!isSupabaseConfigured()) {
    if (isProductionEnvironment()) return null;
    return verifyDemoSession(cookieStore.get(ADMIN_COOKIE)?.value) ? "owner" : null;
  }
  try {
    const supabase = await getSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const service = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );
    const { data } = await service
      .from("admin_roles")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();
    return normalizeStaffRole(data?.role);
  } catch {
    return null;
  }
}

/** Returns true when the current request is an authorized staff member. */
export async function isAdmin(): Promise<boolean> {
  return (await getAdminRole()) !== null;
}

/** Guard for admin pages and server actions. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) {
    redirect("/admin/login");
  }
}

/** Throws instead of redirecting — for server actions. */
export async function assertAdmin(): Promise<void> {
  if (!(await isAdmin())) {
    throw new Error("FORBIDDEN");
  }
}

/** Server-side permission check for a specific admin capability. */
export async function assertPermission(permission: AdminPermission): Promise<void> {
  const role = await getAdminRole();
  if (!roleCan(role, permission)) {
    throw new Error("FORBIDDEN");
  }
}

/**
 * Page guard variant of assertPermission(). `fallback` lets a role with no
 * access to the requested area land on its own home instead of the main
 * dashboard (e.g. seller → /admin/seller).
 */
export async function requirePermission(permission: AdminPermission, fallback = "/admin"): Promise<void> {
  const role = await getAdminRole();
  if (!role) {
    redirect("/admin/login");
  }
  if (!roleCan(role, permission)) {
    redirect(fallback);
  }
}

export async function setDemoAdminCookie() {
  if (isProductionEnvironment()) throw new Error("Demo authentication is disabled in production");
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, demoSessionValue(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 12,
    path: "/",
  });
}

export async function clearAdminCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
  if (isSupabaseConfigured()) {
    try {
      const supabase = await getSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  }
}

export async function supabaseSignIn(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = await getSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) return { ok: false, error: "Неверный email или пароль" };
    const service = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );
    const { data: role } = await service.from("admin_roles").select("user_id").eq("user_id", data.user.id).maybeSingle();
    if (!role) {
      await supabase.auth.signOut();
      return { ok: false, error: "У этой учётной записи нет прав администратора" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Ошибка входа. Попробуйте ещё раз." };
  }
}