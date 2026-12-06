/**
 * Client-safe role/permission constants. This is the canonical matrix used by
 * server guards (via `permissions.ts`), chat APIs and the admin navigation —
 * keep it free of server-only imports.
 */
export type StaffRole = "owner" | "manager" | "seller" | "admin";
export type AdminPermission =
  | "products"
  | "orders"
  | "chats"
  | "inventory"
  | "size_guides"
  | "looks"
  | "settings"
  | "staff";

/**
 * `admin` is a legacy role kept for databases provisioned before 0003;
 * it is treated as a full owner.
 */
const MATRIX: Record<StaffRole, ReadonlySet<AdminPermission>> = {
  owner: new Set(["products", "orders", "chats", "inventory", "size_guides", "looks", "settings", "staff"]),
  admin: new Set(["products", "orders", "chats", "inventory", "size_guides", "looks", "settings", "staff"]),
  manager: new Set(["products", "orders", "chats", "inventory", "size_guides", "looks"]),
  seller: new Set(["chats"]),
};

export function normalizeStaffRole(value: string | null | undefined): StaffRole | null {
  if (value === "owner" || value === "manager" || value === "seller" || value === "admin") return value;
  return null;
}

export function roleCan(role: StaffRole | null, permission: AdminPermission): boolean {
  if (!role) return false;
  return MATRIX[role].has(permission);
}
