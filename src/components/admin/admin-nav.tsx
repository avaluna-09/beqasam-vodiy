"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { brandConfig } from "@/lib/brand/config";
import {
  Boxes,
  FolderTree,
  Headset,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Ruler,
  Settings,
  Shirt,
  ShoppingCart,
  Store,
} from "lucide-react";
import { logoutAction } from "@/lib/admin/actions";
import { landingPathForRole, visibleAdminNavItems, type AdminNavIcon } from "@/lib/admin/navigation";
import type { StaffRole } from "@/lib/admin/role-matrix";
import { cn } from "@/lib/utils";

// Icons are presentation-only; visibility comes from the shared role matrix.
const ICONS: Record<AdminNavIcon, typeof Package> = {
  dashboard: LayoutDashboard,
  orders: ShoppingCart,
  inventory: Boxes,
  size_guides: Ruler,
  looks: Shirt,
  seller: Headset,
  chats: MessageSquare,
  products: Package,
  categories: FolderTree,
  settings: Settings,
};

const ROLE_LABELS: Record<StaffRole, string> = {
  owner: "Владелец",
  admin: "Владелец",
  manager: "Менеджер",
  seller: "Продавец",
};

export function AdminNav({ demoMode, role }: { demoMode: boolean; role: StaffRole }) {
  const pathname = usePathname();
  const links = visibleAdminNavItems(role);

  return (
    <aside className="on-dark flex shrink-0 flex-col border-b border-cream/10 bg-espresso lg:min-h-dvh lg:w-60 lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between px-5 py-5 lg:block">
        <Link href={landingPathForRole(role)} className="font-display text-lg font-medium uppercase tracking-[0.28em] text-cream">
          {brandConfig.name}
        </Link>
        <p className="mt-1 hidden text-[10px] uppercase tracking-luxe text-pistachio/60 lg:block">
          {ROLE_LABELS[role]} {demoMode && "· демо"}
        </p>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 no-scrollbar lg:flex-1 lg:flex-col lg:px-3 lg:pb-0" aria-label="Админ-навигация">
        {links.map((link) => {
          const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
          const Icon = ICONS[link.icon];
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2.5 px-3.5 py-2.5 text-[13px] transition-colors duration-300",
                active
                  ? "bg-bronze/15 text-bronze-soft"
                  : "text-pistachio/80 hover:bg-cream/5 hover:text-cream"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden strokeWidth={1.4} />
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="hidden border-t border-cream/10 p-3 lg:block">
        <Link
          href="/ru"
          className="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-pistachio/80 transition-colors hover:text-cream"
        >
          <Store className="h-4 w-4" aria-hidden strokeWidth={1.4} />
          Открыть витрину
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-pistachio/80 transition-colors hover:text-cream"
          >
            <LogOut className="h-4 w-4" aria-hidden strokeWidth={1.4} />
            Выйти
          </button>
        </form>
      </div>
    </aside>
  );
}
