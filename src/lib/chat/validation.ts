import { z } from "zod";
import { phoneSchema } from "@/lib/validation/checkout";

export const chatProductSnapshotSchema = z.object({
  productId: z.string().min(1).max(80),
  slug: z.string().max(160).nullable().optional(),
  name: z.string().trim().min(1).max(200),
  image: z.string().max(600).nullable().optional(),
  price: z.number().int().nonnegative().nullable().optional(),
  variantId: z.string().max(80).nullable().optional(),
  size: z.string().max(30).nullable().optional(),
  color: z.string().max(60).nullable().optional(),
  colorHex: z.string().max(20).nullable().optional(),
});

export const chatIdentifySchema = z.object({
  name: z.string().trim().min(2, "name").max(120),
  phone: phoneSchema,
  locale: z.enum(["ru", "uz"]),
  productSnapshot: chatProductSnapshotSchema.nullable().optional(),
  website: z.string().max(0).optional(),
});

export const chatMessageSchema = z.object({
  body: z.string().trim().min(1, "required").max(4000, "too_long"),
});

export const chatOtpRequestSchema = z.object({
  phone: phoneSchema,
});

export const chatOtpVerifySchema = z.object({
  phone: phoneSchema,
  code: z.string().trim().regex(/^\d{6}$/, "invalid_code"),
});

export const chatStatusSchema = z.object({
  status: z.enum(["open", "pending", "closed"]),
});

export const chatAssignSchema = z.object({
  operatorUserId: z.string().max(80).nullable(),
});

export const chatOperatorSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  isActive: z.boolean().optional(),
});

export type ChatIdentifyInput = z.infer<typeof chatIdentifySchema>;
export type ChatProductSnapshotInput = z.infer<typeof chatProductSnapshotSchema>;
