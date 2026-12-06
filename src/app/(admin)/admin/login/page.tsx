import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminRole } from "@/lib/admin/auth";
import { landingPathForRole } from "@/lib/admin/navigation";
import { isSupabaseConfigured } from "@/lib/db";
import { LoginForm } from "@/components/admin/login-form";

export const metadata: Metadata = { title: "Вход — Админ-панель" };

export default async function AdminLoginPage() {
  const role = await getAdminRole();
  if (role) redirect(landingPathForRole(role));
  return <LoginForm supabaseMode={isSupabaseConfigured()} />;
}
