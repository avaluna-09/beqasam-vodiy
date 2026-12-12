import type { Metadata } from "next";
import "@/styles/globals.css";
import { fontDisplay, fontSans } from "@/lib/fonts";
import { getAdminRole } from "@/lib/admin/auth";
import { isDemoStorageAllowed } from "@/lib/db";
import { AdminNav } from "@/components/admin/admin-nav";
import { cn } from "@/lib/utils";
import { brandConfig } from "@/lib/brand/config";

export const metadata: Metadata = {
  title: `Админ-панель — ${brandConfig.name}`,
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const role = await getAdminRole();
  const demoMode = isDemoStorageAllowed();

  return (
    <html lang="ru" className={cn(fontSans.variable, fontDisplay.variable)}>
      <body className="min-h-dvh bg-cream text-espresso">
        {role ? (
          <div className="flex min-h-dvh flex-col lg:flex-row">
            <AdminNav demoMode={demoMode} role={role} />
            <div className="min-w-0 flex-1">
              {demoMode && (
                <p className="border-b border-line bg-pistachio/40 px-6 py-2 text-[11px] leading-relaxed text-chocolate">
                  Демо-режим: данные хранятся локально в .data/demo-db.json и не предназначены для реальных продаж.
                  Подключите Supabase для production.
                </p>
              )}
              <main className="px-5 py-8 sm:px-8 lg:px-10">{children}</main>
            </div>
          </div>
        ) : (
          <main>{children}</main>
        )}
      </body>
    </html>
  );
}
