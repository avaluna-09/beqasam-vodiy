import { z } from "zod";
import { MAX_CART_QUANTITY } from "@/lib/cart/stock";
import { isRegionId } from "@/lib/regions";

export const phoneSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .refine((v) => /^998\d{9}$/.test(v), "invalid_phone");

export const checkoutSchema = z.object({
  customer_name: z.string().trim().min(2, "name").max(120),
  customer_phone: phoneSchema,
  delivery_region: z.string().refine(isRegionId, "region"),
  delivery_city: z.string().trim().min(2, "city").max(120),
  delivery_address: z.string().trim().min(5, "address").max(300),
  delivery_type: z.string().min(1, "required").max(60),
  customer_comment: z.string().trim().max(500).optional().nullable(),
  payment_preference: z.string().min(1).max(60),
  privacy_agreed: z.literal(true, { errorMap: () => ({ message: "privacy" }) }),
  locale: z.enum(["ru", "uz"]),
  idempotency_key: z.string().min(8).max(80),
  // honeypot — must stay empty
  website: z.string().max(0).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        variant_id: z.string().min(1).max(80),
        quantity: z.number().int().min(1).max(MAX_CART_QUANTITY),
      })
    )
    .min(1, "empty_cart")
    .max(30),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const cartValidateSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1).max(80),
        quantity: z.number().int().min(1).max(MAX_CART_QUANTITY),
      })
    )
    .max(30),
});