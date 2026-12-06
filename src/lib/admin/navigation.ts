import { roleCan, type AdminPermission, type StaffRole } from "./role-matrix";

export type AdminNavIcon =
  | "dashboard"
  | "orders"
  | "inventory"
  | "size_guides"
  | "looks"
  | "seller"
  | "chats"
  | "products"
  | "categories"
  | "settings";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: AdminNavIcon;
  permission: AdminPermission;
  exact?: boolean;
}

/** Shared by the client navigation and its tests — no second permission map. */
export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { href: "/admin", label: "Дашборд", icon: "dashboard", permission: "products", exact: true },
  { href: "/admin/orders", label: "Заказы", icon: "orders", permission: "orders" },
  { href: "/admin/inventory", label: "Остатки", icon: "inventory", permission: "inventory" },
  { href: "/admin/size-guides", label: "Размеры", icon: "size_guides", permission: "size_guides" },
  { href: "/admin/looks", label: "Образы", icon: "looks", permission: "looks" },
  { href: "/admin/seller", label: "Панель продавца", icon: "seller", permission: "chats" },
  { href: "/admin/chats", label: "Чаты", icon: "chats", permission: "chats" },
  { href: "/admin/products", label: "Товары", icon: "products", permission: "products" },
  { href: "/admin/categories", label: "Категории", icon: "categories", permission: "products" },
  { href: "/admin/settings", label: "Настройки", icon: "settings", permission: "settings" },
] as const;

export function visibleAdminNavItems(role: StaffRole): AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter((item) => roleCan(role, item.permission));
}

/** Sellers have no products/orders access: their landing page is chats-only. */
export function landingPathForRole(role: StaffRole | null): string {
  if (!role) return "/admin/login";
  return roleCan(role, "products") ? "/admin" : "/admin/seller";
}
