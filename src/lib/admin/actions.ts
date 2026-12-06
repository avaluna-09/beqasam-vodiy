"use server";

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getStore, isDemoStorageAllowed, isSupabaseConfigured } from "@/lib/db";
import type { OutfitInput, SizeGuideInput } from "@/lib/db/repository";
import {
  assertPermission,
  checkDemoPassword,
  clearAdminCookie,
  getAdminRole,
  setDemoAdminCookie,
  supabaseSignIn,
} from "@/lib/admin/auth";
import { landingPathForRole } from "@/lib/admin/navigation";
import { buildVariantInputs } from "@/lib/admin/product-variants";
import { isRegisteredPaymentMethod } from "@/lib/payments/registry";
import { slugify } from "@/lib/utils";
import { sendOrderNotification } from "@/lib/telegram/notify";
import type { OrderStatus, PaymentStatus, StoreSettings } from "@/types";

export interface ActionResult {
  ok: boolean;
  error?: string;
  id?: string;
  url?: string;
}

function revalidateStorefront() {
  revalidatePath("/", "layout");
}

/* ---------------- Auth ---------------- */

export async function loginAction(
  _prev: { error?: string } | null,
  formData: FormData
): Promise<{ error?: string }> {
  if (isDemoStorageAllowed()) {
    const password = String(formData.get("password") ?? "");
    if (!checkDemoPassword(password)) {
      return { error: "Неверный пароль администратора" };
    }
    await setDemoAdminCookie();
  } else if (!isSupabaseConfigured()) {
    return { error: "Supabase не настроен для production" };
  } else {
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const result = await supabaseSignIn(email, password);
    if (!result.ok) return { error: result.error };
  }
  redirect(landingPathForRole(await getAdminRole()));
}

export async function logoutAction(): Promise<void> {
  await clearAdminCookie();
  redirect("/admin/login");
}

/* ---------------- Products ---------------- */

const productSchema = z.object({
  id: z.string().optional(),
  name_ru: z.string().trim().min(2).max(160),
  name_uz: z.string().trim().min(2).max(160),
  description_ru: z.string().trim().max(4000),
  description_uz: z.string().trim().max(4000),
  category_id: z.string().min(1),
  gender: z.enum(["women", "men"]),
  base_price_uzs: z.number().int().positive().max(1_000_000_000),
  sale_price_uzs: z.number().int().positive().nullable(),
  is_active: z.boolean(),
  is_featured: z.boolean(),
});

const variantSchema = z.object({
  id: z.string().optional(),
  size: z.string().trim().min(1).max(12),
  color_name: z.string().trim().min(1).max(60),
  color_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  // Empty SKU is intentional: the server generates a unique one after parsing.
  sku: z.string().trim().max(60).default(""),
  stock_quantity: z.number().int().min(0).max(100000),
});

export async function saveProductAction(
  payload: z.infer<typeof productSchema> & { variants: z.infer<typeof variantSchema>[] }
): Promise<ActionResult> {
  await assertPermission("products");
  const parsed = productSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Проверьте поля товара" };
  const variantsParsed = z.array(variantSchema).max(200).safeParse(payload.variants);
  if (!variantsParsed.success) return { ok: false, error: "Проверьте варианты (размер / цвет / артикул)" };

  const { id, ...input } = parsed.data;
  if (input.sale_price_uzs != null && input.sale_price_uzs >= input.base_price_uzs) {
    return { ok: false, error: "Цена со скидкой должна быть ниже базовой цены" };
  }

  const store = getStore();
  try {
    // One read gives us both the unique slug and the SKUs already used by other
    // products. The current product's old SKUs are freed by replaceVariants.
    const products = await store.adminListProducts();
    const existingSlugs = new Set(products.map((p) => p.slug));
    const baseSlug = slugify(input.name_ru) || "product";
    let slug = baseSlug;
    let n = 2;
    while (existingSlugs.has(slug)) {
      slug = `${baseSlug}-${n++}`;
    }

    let productId = id;
    if (productId) {
      await store.updateProduct(productId, input);
    } else {
      const created = await store.createProduct({ ...input, slug });
      productId = created.id;
    }

    const productSlug = products.find((p) => p.id === productId)?.slug ?? slug;
    const reservedSkus = new Set(
      products
        .filter((p) => p.id !== productId)
        .flatMap((p) => (p.variants ?? []).map((v) => v.sku).filter(Boolean))
    );
    const variants = buildVariantInputs(variantsParsed.data, {
      productId,
      slug: productSlug,
      name: input.name_ru,
      reservedSkus,
    });
    if (!variants.ok) return variants;
    await store.replaceVariants(productId, variants.variants);
    revalidateStorefront();
    return { ok: true, id: productId };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ошибка сохранения";
    return { ok: false, error: message.includes("duplicate") ? "Артикул (SKU) должен быть уникальным" : message };
  }
}

export async function toggleProductActiveAction(id: string, active: boolean): Promise<ActionResult> {
  await assertPermission("products");
  try {
    await getStore().setProductActive(id, active);
    revalidateStorefront();
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось изменить видимость товара" };
  }
}

/* ---------------- Images ---------------- */

const ALLOWED_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);
const MAX_SIZE = 5 * 1024 * 1024;

export async function uploadImageAction(formData: FormData): Promise<ActionResult> {
  await assertPermission("products");
  const productId = String(formData.get("productId") ?? "");
  const file = formData.get("file");
  const altRu = String(formData.get("alt_ru") ?? "");
  const altUz = String(formData.get("alt_uz") ?? "");
  if (!productId || !(file instanceof File)) return { ok: false, error: "Файл не получен" };
  if (!ALLOWED_TYPES.has(file.type)) return { ok: false, error: "Допустимы только JPEG, PNG или WebP" };
  if (file.size > MAX_SIZE) return { ok: false, error: "Файл больше 5 МБ" };

  const store = getStore();
  const product = await store.adminGetProduct(productId);
  if (!product) return { ok: false, error: "Товар не найден" };

  try {
    let url: string;
    if (store.mode === "demo") {
      const ext = ALLOWED_TYPES.get(file.type)!;
      const dir = path.join(process.cwd(), "public", "uploads");
      fs.mkdirSync(dir, { recursive: true });
      const filename = `${randomUUID()}.${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(path.join(dir, filename), buffer);
      url = `/uploads/${filename}`;
    } else {
      const { createClient } = await import("@supabase/supabase-js");
      const service = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { auth: { persistSession: false } }
      );
      const ext = ALLOWED_TYPES.get(file.type)!;
      const objectPath = `${productId}/${randomUUID()}.${ext}`;
      const { error } = await service.storage
        .from("product-images")
        .upload(objectPath, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
      if (error) return { ok: false, error: error.message };
      const { data } = service.storage.from("product-images").getPublicUrl(objectPath);
      url = data.publicUrl;
    }
    await store.addProductImage(productId, {
      url,
      alt_ru: altRu || product.name_ru,
      alt_uz: altUz || product.name_uz,
      sort_order: (product.images ?? []).length,
    });
    revalidateStorefront();
    return { ok: true, url };
  } catch {
    return { ok: false, error: "Не удалось загрузить изображение" };
  }
}

export async function deleteImageAction(productId: string, imageId: string): Promise<ActionResult> {
  await assertPermission("products");
  try {
    await getStore().removeProductImage(productId, imageId);
    revalidateStorefront();
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось удалить изображение" };
  }
}

/* ---------------- Categories ---------------- */

const categorySchema = z.object({
  id: z.string().optional(),
  slug: z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/),
  gender: z.enum(["women", "men"]),
  name_ru: z.string().trim().min(1).max(80),
  name_uz: z.string().trim().min(1).max(80),
  sort_order: z.number().int().min(0).max(1000),
  is_active: z.boolean(),
});

export async function saveCategoryAction(payload: z.infer<typeof categorySchema>): Promise<ActionResult> {
  await assertPermission("products");
  const parsed = categorySchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Проверьте поля категории (slug — латиница, цифры, дефис)" };
  const store = getStore();
  try {
    const { id, ...input } = parsed.data;
    if (id) {
      await store.updateCategory(id, input);
    } else {
      await store.createCategory(input);
    }
    revalidateStorefront();
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    return { ok: false, error: message.includes("duplicate") ? "Такой slug уже есть в этом разделе" : "Не удалось сохранить категорию" };
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  await assertPermission("products");
  const result = await getStore().deleteCategory(id);
  if (!result.ok) return { ok: false, error: "В категории есть товары — сначала перенесите их" };
  revalidateStorefront();
  return { ok: true };
}

/* ---------------- Orders ---------------- */

const ORDER_STATUSES: OrderStatus[] = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];
const PAYMENT_STATUSES: PaymentStatus[] = [
  "pending",
  "awaiting_confirmation",
  "processing",
  "paid",
  "failed",
  "cancelled",
  "refunded",
  "partially_refunded",
];

export async function setOrderStatusAction(id: string, status: OrderStatus): Promise<ActionResult> {
  await assertPermission("orders");
  if (!ORDER_STATUSES.includes(status)) return { ok: false, error: "Недопустимый статус" };
  try {
    await getStore().adminSetOrderStatus(id, status);
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.includes("INSUFFICIENT_STOCK")) {
      return { ok: false, error: "Недостаточно товара для повторного подтверждения заказа" };
    }
    if (message.includes("RESERVATION_EXPIRED")) {
      return { ok: false, error: "Резерв истёк — заказ отменён. Сначала создайте новый заказ." };
    }
    return { ok: false, error: "Не удалось изменить статус" };
  }
}

export async function setPaymentStatusAction(id: string, status: PaymentStatus): Promise<ActionResult> {
  await assertPermission("orders");
  if (!PAYMENT_STATUSES.includes(status)) return { ok: false, error: "Недопустимый статус оплаты" };
  try {
    await getStore().adminSetPaymentStatus(id, status);
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось изменить статус оплаты" };
  }
}

export async function saveOrderNotesAction(id: string, notes: string): Promise<ActionResult> {
  await assertPermission("orders");
  try {
    await getStore().adminSetOrderNotes(id, notes.slice(0, 2000));
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось сохранить заметку" };
  }
}

export async function retryTelegramAction(orderId: string): Promise<ActionResult> {
  await assertPermission("orders");
  const store = getStore();
  const order = await store.adminGetOrder(orderId);
  if (!order) return { ok: false, error: "Заказ не найден" };
  const result = await sendOrderNotification(order);
  if (result.ok) {
    await store.markTelegramResult(orderId, true);
    revalidatePath("/admin", "layout");
    return { ok: true };
  }
  await store.markTelegramResult(orderId, false, result.error);
  return {
    ok: false,
    error: result.skipped
      ? "Telegram не настроен: задайте TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID"
      : `Ошибка отправки: ${result.error}`,
  };
}

/* ---------------- Settings ---------------- */

/* ---------------- Inventory ---------------- */

export async function adjustInventoryAction(
  variantId: string,
  delta: number,
  reason: string
): Promise<ActionResult> {
  await assertPermission("inventory");
  if (!Number.isInteger(delta) || delta === 0) return { ok: false, error: "Некорректное изменение остатка" };
  try {
    await getStore().adjustInventory(variantId, delta, reason.trim() || "manual_adjustment");
    revalidateStorefront();
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Не удалось изменить остаток";
    return { ok: false, error: message.includes("stock") ? "Недостаточно товара для списания" : message };
  }
}

export async function releaseExpiredReservationsAction(): Promise<ActionResult> {
  await assertPermission("inventory");
  try {
    const released = await getStore().releaseExpiredReservations();
    revalidateStorefront();
    return { ok: true, id: String(released) };
  } catch {
    return { ok: false, error: "Не удалось освободить истёкшие резервы" };
  }
}

/* ---------------- Size guides ---------------- */

const measurementSchema = z.object({
  size_label: z.string().trim().min(1).max(12),
  garment_chest_cm: z.number().min(30).max(250).nullable(),
  garment_waist_cm: z.number().min(30).max(250).nullable(),
  garment_hips_cm: z.number().min(30).max(250).nullable(),
  garment_length_cm: z.number().min(20).max(250).nullable(),
  height_min_cm: z.number().min(100).max(230).nullable(),
  height_max_cm: z.number().min(100).max(230).nullable(),
  sort_order: z.number().int().min(0).max(1000),
});

const sizeGuideSchema = z.object({
  id: z.string().optional(),
  product_id: z.string().nullable(),
  category_id: z.string().nullable(),
  name_ru: z.string().trim().min(2).max(120),
  name_uz: z.string().trim().min(2).max(120),
  garment_type: z.string().trim().max(80),
  fit_preference: z.enum(["relaxed", "regular", "fitted"]).nullable().optional(),
  stretch_percent: z.number().min(0).max(50).nullable().optional(),
  fit_notes_ru: z.string().trim().max(1000),
  fit_notes_uz: z.string().trim().max(1000),
  is_active: z.boolean(),
  measurements: z.array(measurementSchema).max(30),
});

export async function saveSizeGuideAction(input: SizeGuideInput): Promise<ActionResult> {
  await assertPermission("size_guides");
  const parsed = sizeGuideSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Проверьте данные таблицы размеров" };
  if (!parsed.data.product_id && !parsed.data.category_id) {
    return { ok: false, error: "Укажите товар или категорию" };
  }
  try {
    const guide = await getStore().saveSizeGuide(parsed.data as SizeGuideInput);
    revalidateStorefront();
    return { ok: true, id: guide.id };
  } catch {
    return { ok: false, error: "Не удалось сохранить таблицу размеров" };
  }
}

export async function deleteSizeGuideAction(id: string): Promise<ActionResult> {
  await assertPermission("size_guides");
  try {
    await getStore().deleteSizeGuide(id);
    revalidateStorefront();
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось удалить таблицу размеров" };
  }
}

/* ---------------- Outfits ---------------- */

const outfitSchema = z.object({
  id: z.string().optional(),
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/),
  title_ru: z.string().trim().min(2).max(120),
  title_uz: z.string().trim().min(2).max(120),
  description_ru: z.string().trim().max(1000),
  description_uz: z.string().trim().max(1000),
  gender: z.enum(["women", "men"]).nullable(),
  season: z.string().trim().max(40),
  style: z.string().trim().max(40),
  is_active: z.boolean(),
  product_ids: z.array(z.string()).max(12),
});

export async function saveOutfitAction(input: OutfitInput): Promise<ActionResult> {
  await assertPermission("looks");
  const parsed = outfitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Проверьте данные образа" };
  try {
    const outfit = await getStore().saveOutfit(parsed.data as OutfitInput);
    revalidateStorefront();
    return { ok: true, id: outfit.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Не удалось сохранить образ";
    return { ok: false, error: message.includes("SLUG") ? "Такой slug уже используется" : message };
  }
}

export async function deleteOutfitAction(id: string): Promise<ActionResult> {
  await assertPermission("looks");
  try {
    await getStore().deleteOutfit(id);
    revalidateStorefront();
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось удалить образ" };
  }
}

export async function saveSettingsAction(patch: Partial<StoreSettings>): Promise<ActionResult> {
  await assertPermission("settings");
  const schema = z.object({
    tagline: z.string().max(120).optional(),
    announcement_ru: z.string().max(200).optional(),
    announcement_uz: z.string().max(200).optional(),
    announcement_enabled: z.boolean().optional(),
    contact_phone: z.string().max(40).optional(),
    telegram_url: z.string().max(200).optional(),
    instagram_url: z.string().max(200).optional(),
    business_address: z.string().max(300).optional(),
    working_hours: z.string().max(120).optional(),
    size_guide_enabled: z.boolean().optional(),
    size_guide_ru: z.string().max(4000).optional(),
    size_guide_uz: z.string().max(4000).optional(),
    reservation_ttl_minutes: z.number().int().min(1).max(1440).optional(),
    low_stock_threshold: z.number().int().min(1).max(100).optional(),
    shipping_methods: z
      .array(
        z.object({
          id: z.string().min(1).max(60),
          name_ru: z.string().min(1).max(100),
          name_uz: z.string().min(1).max(100),
          description_ru: z.string().max(300),
          description_uz: z.string().max(300),
          fee_uzs: z.number().int().min(0).nullable(),
          is_active: z.boolean(),
          sort_order: z.number().int().min(0),
        })
      )
      .max(10)
      .optional(),
    payment_methods: z
      .array(
        z.object({
          id: z.string().min(1).max(60),
          name_ru: z.string().min(1).max(100),
          name_uz: z.string().min(1).max(100),
          enabled: z.boolean(),
        })
      )
      .max(10)
      .optional(),
  });
  const parsed = schema.safeParse(patch);
  if (!parsed.success) return { ok: false, error: "Проверьте поля настроек" };
  // Fail closed: stubs and arbitrary IDs must never become checkout options.
  if (parsed.data.payment_methods?.some((m) => !isRegisteredPaymentMethod(m.id))) {
    return { ok: false, error: "Неизвестный способ оплаты" };
  }
  try {
    await getStore().updateSettings(parsed.data);
    revalidateStorefront();
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось сохранить настройки" };
  }
}
