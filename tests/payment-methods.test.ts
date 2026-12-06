import { describe, expect, it } from "vitest";
import {
  REGISTERED_PAYMENT_METHOD_IDS,
  isRegisteredPaymentMethod,
} from "@/lib/payments/registry";

/** Payment stubs must stay outside the only allow-list used by checkout/admin settings. */
describe("payment method allow-list", () => {
  it("permits only the real on-confirmation flow", () => {
    expect(REGISTERED_PAYMENT_METHOD_IDS).toEqual(["on_confirmation"]);
    expect(isRegisteredPaymentMethod("on_confirmation")).toBe(true);
  });

  it("rejects unconfigured stubs and arbitrary ids", () => {
    expect(isRegisteredPaymentMethod("click")).toBe(false);
    expect(isRegisteredPaymentMethod("payme")).toBe(false);
    expect(isRegisteredPaymentMethod("paid")).toBe(false);
    expect(isRegisteredPaymentMethod("")).toBe(false);
    expect(isRegisteredPaymentMethod(undefined)).toBe(false);
  });
});
