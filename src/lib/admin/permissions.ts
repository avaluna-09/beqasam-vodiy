import "server-only";

/**
 * Server-facing entry point. The matrix itself lives in a client-safe module
 * so navigation and server guards cannot drift apart.
 */
export type { AdminPermission, StaffRole } from "./role-matrix";
export { normalizeStaffRole, roleCan } from "./role-matrix";
