import "server-only";
import type { Order } from "@/types";
import { isRegisteredPaymentMethod } from "./registry";

/**
 * Modular payment-provider layer.
 *
 * MVP: the only enabled provider is `on_confirmation` — the seller confirms
 * the order and arranges payment manually. No fake "pay now" buttons.
 *
 * Click / Payme are prepared as stubs: they are NOT registered until real
 * merchant credentials exist and their flows are implemented + tested.
 * To add one: implement PaymentProvider, register it in `providers` below,
 * and add its id to store_settings.payment_methods via the admin panel.
 */

export interface PaymentInitResult {
  /** Where to send the customer next (null = stay on success page). */
  redirect_url: string | null;
  /** Human-readable instruction shown on the order success page. */
  instruction_ru: string;
  instruction_uz: string;
}

export interface PaymentProvider {
  id: string;
  /** Called after the order is created. Must never invalidate the order. */
  initPayment(order: Order): Promise<PaymentInitResult>;
  /** Verify + handle a provider webhook/callback. Returns new payment status. */
  handleCallback(payload: unknown): Promise<{ ok: boolean; payment_status?: string }>;
}

/** MVP: payment arranged with the seller after order confirmation. */
const onConfirmation: PaymentProvider = {
  id: "on_confirmation",
  async initPayment() {
    return {
      redirect_url: null,
      instruction_ru:
        "Мы свяжемся с вами для подтверждения заказа и уточнения способа оплаты.",
      instruction_uz:
        "Buyurtmani tasdiqlash va toʻlov usulini aniqlashtirish uchun siz bilan bogʻlanamiz.",
    };
  },
  async handleCallback() {
    return { ok: false };
  },
};

/**
 * Click stub — NOT active. Requires CLICK_MERCHANT_ID, CLICK_SERVICE_ID,
 * CLICK_SECRET_KEY and an implemented, tested callback flow.
 */
const clickStub: PaymentProvider = {
  id: "click",
  async initPayment(): Promise<PaymentInitResult> {
    throw new Error("Click integration is not configured");
  },
  async handleCallback() {
    throw new Error("Click integration is not configured");
  },
};

/**
 * Payme stub — NOT active. Requires PAYME_MERCHANT_ID, PAYME_SECRET_KEY
 * and an implemented, tested JSON-RPC callback flow.
 */
const paymeStub: PaymentProvider = {
  id: "payme",
  async initPayment(): Promise<PaymentInitResult> {
    throw new Error("Payme integration is not configured");
  },
  async handleCallback() {
    throw new Error("Payme integration is not configured");
  },
};

/** Only providers listed here can ever be used. Stubs stay unregistered. */
const providers: Record<string, PaymentProvider> = {
  on_confirmation: onConfirmation,
};

// Keep references so the stubs are documented, tree-shaken nowhere near checkout.
void clickStub;
void paymeStub;

export function getPaymentProvider(id: string): PaymentProvider {
  if (!isRegisteredPaymentMethod(id) || !providers[id]) {
    throw new Error(`Unknown payment provider: ${id}`);
  }
  return providers[id];
}

export { isRegisteredPaymentMethod } from "./registry";