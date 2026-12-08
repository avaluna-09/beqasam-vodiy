"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/config";
import type { StoreSettings } from "@/types";
import { regions } from "@/lib/regions";
import { cn, formatPrice } from "@/lib/utils";
import { useCart } from "@/components/cart/cart-context";
import { cartWithinStock } from "@/lib/cart/stock";
import { useCartStockSync } from "@/lib/cart/use-cart-stock";

type Errors = Partial<Record<string, string>>;

function secureIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  if (typeof cryptoApi?.getRandomValues === "function") {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    return `checkout-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  }
  throw new Error("Secure random number generation is unavailable");
}

function normalizePhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("998")) digits = digits.slice(3);
  digits = digits.slice(0, 9);
  const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)].filter(Boolean);
  return parts.length ? `+998 ${parts.join(" ")}` : raw.trim() === "" ? "" : "+998 ";
}

export function CheckoutForm({
  locale,
  dict,
  settings,
}: {
  locale: Locale;
  dict: Dictionary;
  settings: StoreSettings;
}) {
  const router = useRouter();
  const { items, subtotal, hydrated, clear } = useCart();
  const {
    status: stockStatus,
    result: stockSyncResult,
    retry: retryStockCheck,
  } = useCartStockSync(locale);
  const checkoutReady = stockStatus === "done" && cartWithinStock(items);
  const idempotencyKey = useRef<string>(secureIdempotencyKey());

  const shippingMethods = settings.shipping_methods.filter((m) => m.is_active);
  const paymentMethods = settings.payment_methods.filter((m) => m.enabled);

  const [form, setForm] = useState({
    customer_name: "",
    customer_phone: "",
    delivery_region: "",
    delivery_city: "",
    delivery_address: "",
    delivery_type: shippingMethods[0]?.id ?? "",
    customer_comment: "",
    payment_preference: paymentMethods[0]?.id ?? "on_confirmation",
    privacy_agreed: false,
    website: "", // honeypot
  });
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const selectedMethod = shippingMethods.find((m) => m.id === form.delivery_type);
  const deliveryFee = selectedMethod?.fee_uzs ?? null;
  const total = subtotal + (deliveryFee ?? 0);

  const set = (key: keyof typeof form, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const errorText = useMemo(() => {
    const map: Record<string, string> = {
      name: dict.checkout.errors.name,
      invalid_phone: dict.checkout.errors.phone,
      region: dict.checkout.errors.region,
      city: dict.checkout.errors.city,
      address: dict.checkout.errors.address,
      privacy: dict.checkout.errors.privacy,
      required: dict.checkout.errors.required,
      empty_cart: dict.checkout.errors.cartEmpty,
      payment_method: dict.checkout.errors.generic,
    };
    return (code?: string) => (code ? map[code] ?? dict.checkout.errors.required : dict.checkout.errors.required);
  }, [dict]);

  function validateClient(): boolean {
    const e: Errors = {};
    if (form.customer_name.trim().length < 2) e.customer_name = dict.checkout.errors.name;
    if (!/^998\d{9}$/.test(form.customer_phone.replace(/\D/g, ""))) e.customer_phone = dict.checkout.errors.phone;
    if (!form.delivery_region) e.delivery_region = dict.checkout.errors.region;
    if (form.delivery_city.trim().length < 2) e.delivery_city = dict.checkout.errors.city;
    if (form.delivery_address.trim().length < 5) e.delivery_address = dict.checkout.errors.address;
    if (!form.delivery_type) e.delivery_type = dict.checkout.errors.required;
    if (!form.privacy_agreed) e.privacy_agreed = dict.checkout.errors.privacy;
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setServerError(null);
    if (!validateClient()) return;
    if (items.length === 0) {
      setServerError(dict.checkout.errors.cartEmpty);
      return;
    }
    if (!checkoutReady) {
      setServerError(
        stockStatus === "error" ? dict.cart.stockCheckFailed : dict.checkout.stockLimit
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customer_phone: form.customer_phone.replace(/\D/g, ""),
          customer_comment: form.customer_comment || null,
          locale,
          idempotency_key: idempotencyKey.current,
          items: items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity })),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && data.orderNumber) {
        clear();
        router.push(`/${locale}/order/success?number=${encodeURIComponent(data.orderNumber)}`);
        return;
      }
      if (data?.error === "rate_limit") setServerError(dict.checkout.errors.rateLimit);
      else if (data?.error === "unavailable") setServerError(dict.checkout.errors.stock);
      else if (data?.error === "validation" && data.field) {
        setErrors({ [data.field]: errorText(data.code) });
        setServerError(dict.checkout.errors.generic);
      } else setServerError(dict.checkout.errors.generic);
    } catch {
      setServerError(dict.checkout.errors.generic);
    } finally {
      setSubmitting(false);
    }
  }

  if (hydrated && items.length === 0) {
    return (
      <div className="container-site flex flex-col items-center pb-28 pt-24 text-center">
        <h1 className="editorial-title text-4xl text-chocolate sm:text-5xl">{dict.cart.empty}</h1>
        <Link href={`/${locale}/catalog`} className="btn-primary btn-md mt-9">
          {dict.cart.continueShopping}
        </Link>
      </div>
    );
  }

  const inputCls = (key: string) => cn("field", errors[key] && "border-chocolate focus:border-chocolate");

  return (
    <div className="container-site pb-24 pt-12 sm:pt-16">
      <span className="block h-px w-12 bg-bronze" aria-hidden />
      <h1 className="editorial-title mt-6 max-w-[18ch] text-[clamp(2.5rem,7vw,4.25rem)] uppercase text-chocolate">
        {dict.checkout.title}
      </h1>
      <p className="mt-5 max-w-xl text-[14px] leading-relaxed text-chocolate">{dict.checkout.subtitle}</p>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-14 xl:gap-20"
      >
        <div className="space-y-6">
          {/* Contacts */}
          <section aria-labelledby="checkout-contacts" className="surface-card relative p-7 sm:p-10">
            <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
            <h2 id="checkout-contacts" className="eyebrow">
              {dict.checkout.contactSection}
            </h2>
            <div className="mt-7 grid gap-x-5 gap-y-6 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="customer_name" className="field-label">
                  {dict.checkout.fullName} *
                </label>
                <input
                  id="customer_name"
                  className={inputCls("customer_name")}
                  value={form.customer_name}
                  onChange={(e) => set("customer_name", e.target.value)}
                  placeholder={dict.checkout.fullNamePlaceholder}
                  autoComplete="name"
                  maxLength={120}
                />
                {errors.customer_name && <p className="field-error">{errors.customer_name}</p>}
              </div>
              <div className="min-w-0">
                <label htmlFor="customer_phone" className="field-label">
                  {dict.checkout.phone} *
                </label>
                <input
                  id="customer_phone"
                  className={inputCls("customer_phone")}
                  value={form.customer_phone}
                  onChange={(e) => set("customer_phone", normalizePhoneInput(e.target.value))}
                  placeholder={dict.checkout.phonePlaceholder}
                  inputMode="tel"
                  autoComplete="tel"
                />
                {errors.customer_phone && <p className="field-error">{errors.customer_phone}</p>}
              </div>
            </div>
          </section>

          {/* Delivery */}
          <section aria-labelledby="checkout-delivery" className="surface-card relative p-7 sm:p-10">
            <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
            <h2 id="checkout-delivery" className="eyebrow">
              {dict.checkout.deliverySection}
            </h2>
            <div className="mt-7 grid gap-x-5 gap-y-6 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="delivery_region" className="field-label">
                  {dict.checkout.region} *
                </label>
                <select
                  id="delivery_region"
                  className={cn(inputCls("delivery_region"), "cursor-pointer")}
                  value={form.delivery_region}
                  onChange={(e) => set("delivery_region", e.target.value)}
                >
                  <option value="">{dict.checkout.selectRegion}</option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r[locale]}
                    </option>
                  ))}
                </select>
                {errors.delivery_region && <p className="field-error">{errors.delivery_region}</p>}
              </div>
              <div className="min-w-0">
                <label htmlFor="delivery_city" className="field-label">
                  {dict.checkout.city} *
                </label>
                <input
                  id="delivery_city"
                  className={inputCls("delivery_city")}
                  value={form.delivery_city}
                  onChange={(e) => set("delivery_city", e.target.value)}
                  placeholder={dict.checkout.cityPlaceholder}
                  maxLength={120}
                />
                {errors.delivery_city && <p className="field-error">{errors.delivery_city}</p>}
              </div>
              <div className="min-w-0 sm:col-span-2">
                <label htmlFor="delivery_address" className="field-label">
                  {dict.checkout.address} *
                </label>
                <input
                  id="delivery_address"
                  className={inputCls("delivery_address")}
                  value={form.delivery_address}
                  onChange={(e) => set("delivery_address", e.target.value)}
                  placeholder={dict.checkout.addressPlaceholder}
                  autoComplete="street-address"
                  maxLength={300}
                />
                {errors.delivery_address && <p className="field-error">{errors.delivery_address}</p>}
              </div>
            </div>

            <fieldset className="mt-8">
              <legend className="field-label">{dict.checkout.deliveryMethod} *</legend>
              <div className="space-y-2.5">
                {shippingMethods.map((m) => (
                  <label
                    key={m.id}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 border p-4 transition-all duration-300 ease-silk",
                      form.delivery_type === m.id
                        ? "border-bronze bg-pistachio/30"
                        : "border-line hover:border-bronze hover:bg-pistachio/20"
                    )}
                  >
                    <input
                      type="radio"
                      name="delivery_type"
                      value={m.id}
                      checked={form.delivery_type === m.id}
                      onChange={() => set("delivery_type", m.id)}
                      className="mt-1 h-4 w-4 shrink-0 accent-bronze"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="text-[14px] text-espresso">{locale === "uz" ? m.name_uz : m.name_ru}</span>
                        <span className="shrink-0 text-[13px] tabular-nums text-chocolate">
                          {m.fee_uzs == null ? dict.checkout.deliveryTbd : m.fee_uzs === 0 ? "0" : formatPrice(m.fee_uzs, locale)}
                        </span>
                      </span>
                      <span className="mt-1 block text-[12px] leading-relaxed text-chocolate">
                        {locale === "uz" ? m.description_uz : m.description_ru}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-chocolate">{dict.checkout.deliveryMethodHint}</p>
            </fieldset>

            <div className="mt-8">
              <label htmlFor="customer_comment" className="field-label">
                {dict.checkout.comment}
              </label>
              <textarea
                id="customer_comment"
                className="field min-h-24 resize-y"
                value={form.customer_comment}
                onChange={(e) => set("customer_comment", e.target.value)}
                placeholder={dict.checkout.commentPlaceholder}
                maxLength={500}
              />
            </div>
          </section>

          {/* Payment */}
          <section aria-labelledby="checkout-payment" className="surface-card relative p-7 sm:p-10">
            <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
            <h2 id="checkout-payment" className="eyebrow">
              {dict.checkout.paymentSection}
            </h2>
            <fieldset className="mt-7">
              <legend className="sr-only">{dict.checkout.paymentMethod}</legend>
              <div className="space-y-2.5">
                {paymentMethods.map((m) => (
                  <label
                    key={m.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 border p-4 transition-all duration-300 ease-silk",
                      form.payment_preference === m.id
                        ? "border-bronze bg-pistachio/30"
                        : "border-line hover:border-bronze hover:bg-pistachio/20"
                    )}
                  >
                    <input
                      type="radio"
                      name="payment_preference"
                      value={m.id}
                      checked={form.payment_preference === m.id}
                      onChange={() => set("payment_preference", m.id)}
                      className="h-4 w-4 shrink-0 accent-bronze"
                    />
                    <span className="text-[14px] text-espresso">{locale === "uz" ? m.name_uz : m.name_ru}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-chocolate">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bronze" strokeWidth={1.5} aria-hidden />
              {dict.checkout.paymentNote}
            </p>
          </section>

          {/* Honeypot — hidden from humans */}
          <div className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden>
            <label htmlFor="website">Website</label>
            <input
              id="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={form.website}
              onChange={(e) => set("website", e.target.value)}
            />
          </div>
        </div>

        {/* Summary */}
        <aside className="surface-card relative h-fit p-7 sm:p-10 lg:sticky lg:top-28">
          <span className="absolute inset-x-0 top-0 h-px bg-bronze/50" aria-hidden />
          <h2 className="eyebrow">{dict.checkout.summary}</h2>
          <ul className="mt-7 divide-y divide-line border-t border-line">
            {items.map((i) => (
              <li key={i.variantId} className="flex justify-between gap-3 py-4 text-[13px]">
                <span className="min-w-0 text-chocolate">
                  <span className="block break-words text-espresso">{i.name}</span>
                  {i.size} / {i.color} × {i.quantity}
                </span>
                <span className="shrink-0 tabular-nums text-espresso">{formatPrice(i.unitPrice * i.quantity, locale)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-3 border-t border-line pt-6 text-[14px]">
            <div className="flex justify-between gap-4">
              <dt className="text-chocolate">{dict.cart.subtotal}</dt>
              <dd className="shrink-0 tabular-nums text-espresso">{formatPrice(subtotal, locale)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-chocolate">{dict.cart.delivery}</dt>
              <dd className="shrink-0 tabular-nums text-espresso">
                {deliveryFee == null ? dict.checkout.deliveryTbd : formatPrice(deliveryFee, locale)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-5">
              <dt className="text-[11px] font-semibold uppercase tracking-luxe text-chocolate">{dict.cart.total}</dt>
              <dd className="font-display text-2xl tabular-nums text-espresso">{formatPrice(total, locale)}</dd>
            </div>
          </dl>

          <label className="mt-8 flex cursor-pointer items-start gap-3 text-[12px] leading-relaxed text-chocolate">
            <input
              type="checkbox"
              checked={form.privacy_agreed}
              onChange={(e) => set("privacy_agreed", e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-bronze"
            />
            <span className="min-w-0">
              {dict.checkout.privacyAgree}{" "}
              <Link href={`/${locale}/privacy`} className="text-chocolate underline-offset-4 transition-colors duration-300 hover:text-espresso hover:underline">
                {dict.checkout.privacyLink}
              </Link>{" "}
              {dict.checkout.and}{" "}
              <Link href={`/${locale}/terms`} className="text-chocolate underline-offset-4 transition-colors duration-300 hover:text-espresso hover:underline">
                {dict.checkout.termsLink}
              </Link>
              .
            </span>
          </label>
          {errors.privacy_agreed && <p className="field-error">{errors.privacy_agreed}</p>}

          {(stockSyncResult.removed > 0 || stockSyncResult.limited > 0) && (
            <div className="mt-5 space-y-2" role="status">
              {stockSyncResult.removed > 0 && (
                <p className="border-l-2 border-chocolate/50 bg-pistachio/40 px-4 py-3 text-[12px] leading-relaxed text-chocolate">
                  {dict.cart.unavailableRemoved}
                </p>
              )}
              {stockSyncResult.limited > 0 && (
                <p className="border-l-2 border-chocolate/50 bg-pistachio/40 px-4 py-3 text-[12px] leading-relaxed text-chocolate">
                  {dict.cart.quantityAdjusted}
                </p>
              )}
            </div>
          )}

          {!checkoutReady && (
            <div
              className="mt-5 border-l-2 border-chocolate/50 bg-pistachio/40 px-4 py-3"
              role="alert"
            >
              <p className="text-[12px] leading-relaxed text-chocolate">
                {stockStatus === "error"
                  ? dict.cart.stockCheckFailed
                  : stockStatus === "checking"
                    ? dict.checkout.stockCheck
                    : dict.checkout.stockLimit}
              </p>
              {stockStatus === "error" && (
                <button type="button" onClick={retryStockCheck} className="line-link mt-2 text-[11px]">
                  {dict.cart.retry}
                </button>
              )}
              <Link href={`/${locale}/cart`} className="line-link mt-2 text-[11px]">
                {dict.cart.title}
              </Link>
            </div>
          )}

          {serverError && (
            <p
              className="mt-5 border-l-2 border-chocolate/50 bg-pistachio/40 px-4 py-3 text-[13px] leading-relaxed text-chocolate"
              role="alert"
            >
              {serverError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !hydrated || !checkoutReady}
            className="btn-primary btn-lg mt-8 w-full disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {dict.checkout.placing}
              </>
            ) : (
              dict.checkout.placeOrder
            )}
          </button>
        </aside>
      </form>
    </div>
  );
}
