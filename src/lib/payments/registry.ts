/**
 * Pure allow-list of payment methods that can ever be enabled.
 *
 * Click/Payme are intentionally absent: they remain unregistered stubs until
 * official documentation, merchant credentials and tested callbacks exist.
 * This file is safe to import from tests and from server-only modules.
 */
export const REGISTERED_PAYMENT_METHOD_IDS = ["on_confirmation"] as const;

export type RegisteredPaymentMethodId = (typeof REGISTERED_PAYMENT_METHOD_IDS)[number];

export function isRegisteredPaymentMethod(id: unknown): id is RegisteredPaymentMethodId {
  return typeof id === "string" && (REGISTERED_PAYMENT_METHOD_IDS as readonly string[]).includes(id);
}
