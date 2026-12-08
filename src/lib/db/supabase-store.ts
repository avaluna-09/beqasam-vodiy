import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  CatalogFilters,
  CatalogResult,
  Category,
  Gender,
  InventoryMovement,
  InventoryReservation,
  Order,
  OrderStatus,
  OrderStatusEvent,
  Outfit,
  PaymentRecord,
  PaymentStatus,
  Product,
  ProductImage,
  ProductVariant,
  SizeGuide,
  StoreSettings,
} from "@/types";
import { effectivePrice } from "@/types";
import { compareSizes, sortSizeRows } from "@/lib/sizing/sort";
import { demoSettings } from "./seed";
import type {
  CreateOrderInput,
  CreateOrderResult,
  DashboardStats,
  OutfitInput,
  PaymentInput,
  ProductInput,
  SizeGuideInput,
  StoreRepository,
  TrackedOrder,
  VariantInput,
} from "./repository";

/**
 * Production repository backed by Supabase PostgreSQL.
 * Public reads go through the anon client (RLS restricts to active products).
 * Admin operations use the service-role client and MUST be called only after
 * server-side authorization (see src/lib/admin/auth.ts).
 */

const PRODUCT_SELECT = "*, category:categories(*), images:product_images(*), variants:product_variants(*)";
// Nested joins must explicitly request child tables: `products(*)` alone
// returns only scalar columns, which left look cards without photos or
// variants and made every outfit product appear out of stock.
const OUTFIT_SELECT = `*, items:outfit_items(*, product:products(${PRODUCT_SELECT}))`;

function sortJoined(p: Product): Product {
  p.images = [...(p.images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  p.variants = [...(p.variants ?? [])].sort((a, b) => compareSizes(a.size, b.size));
  return p;
}

export class SupabaseRepository implements StoreRepository {
  readonly mode = "supabase" as const;
  private publicClient: SupabaseClient;
  private adminClient: SupabaseClient;

  constructor(url: string, anonKey: string, serviceKey: string) {
    this.publicClient = createClient(url, anonKey, { auth: { persistSession: false } });
    this.adminClient = createClient(url, serviceKey, { auth: { persistSession: false } });
  }

  async listCategories(gender?: Gender): Promise<Category[]> {
    let q = this.publicClient.from("categories").select("*").eq("is_active", true).order("sort_order");
    if (gender) q = q.eq("gender", gender);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as Category[];
  }

  async adminListCategories(): Promise<Category[]> {
    const { data, error } = await this.adminClient
      .from("categories").select("*").order("gender").order("sort_order");
    if (error) throw new Error(error.message);
    return (data ?? []) as Category[];
  }

  async getVariantSnapshots(variantIds: string[]) {
    if (!variantIds.length) return [];
    const { data, error } = await this.publicClient
      .from("product_variants")
      .select("id, product_id, size, color_name, color_hex, stock_quantity, product:products(id, slug, is_active, name_ru, name_uz, base_price_uzs, sale_price_uzs, images:product_images(url, sort_order))")
      .in("id", variantIds);
    if (error) throw new Error(error.message);
    type Row = {
      id: string;
      product_id: string;
      size: string;
      color_name: string;
      color_hex: string;
      stock_quantity: number;
      product: {
        id: string; slug: string; is_active: boolean; name_ru: string; name_uz: string;
        base_price_uzs: number; sale_price_uzs: number | null;
        images: { url: string; sort_order: number }[];
      } | null;
    };
    return ((data ?? []) as unknown as Row[])
      .filter((r) => r.product)
      .map((r) => ({
        variantId: r.id,
        productId: r.product!.id,
        slug: r.product!.slug,
        active: r.product!.is_active,
        name_ru: r.product!.name_ru,
        name_uz: r.product!.name_uz,
        image: [...(r.product!.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.url ?? null,
        size: r.size,
        color_name: r.color_name,
        color_hex: r.color_hex,
        stock: r.stock_quantity,
        unitPrice: effectivePrice(r.product!),
      }));
  }

  async listProducts(filters: CatalogFilters): Promise<CatalogResult> {
    // Variant-level filters (size/color/stock) are applied after fetch because
    // they span joined rows; catalog sizes for a boutique are small.
    let q = this.publicClient.from("products").select(PRODUCT_SELECT).eq("is_active", true);
    if (filters.gender) q = q.eq("gender", filters.gender);
    if (filters.featured) q = q.eq("is_featured", true);
    if (filters.category) {
      const { data: cats } = await this.publicClient
        .from("categories").select("id").eq("slug", filters.category);
      const ids = (cats ?? []).map((c: { id: string }) => c.id);
      q = q.in("category_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    }
    if (filters.search) {
      const s = filters.search.trim();
      q = q.or(`name_ru.ilike.%${s}%,name_uz.ilike.%${s}%,description_ru.ilike.%${s}%,description_uz.ilike.%${s}%`);
    }
    switch (filters.sort) {
      case "price_asc":
        q = q.order("base_price_uzs", { ascending: true });
        break;
      case "price_desc":
        q = q.order("base_price_uzs", { ascending: false });
        break;
      default:
        q = q.order("created_at", { ascending: false });
    }
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    let list = ((data ?? []) as unknown as Product[]).map(sortJoined);

    if (filters.size) list = list.filter((p) => (p.variants ?? []).some((v) => v.size === filters.size && v.stock_quantity > 0));
    if (filters.color) list = list.filter((p) => (p.variants ?? []).some((v) => v.color_hex.toLowerCase() === filters.color!.toLowerCase() && v.stock_quantity > 0));
    if (filters.inStockOnly) list = list.filter((p) => (p.variants ?? []).some((v) => v.stock_quantity > 0));
    if (filters.priceMin != null) list = list.filter((p) => effectivePrice(p) >= filters.priceMin!);
    if (filters.priceMax != null) list = list.filter((p) => effectivePrice(p) <= filters.priceMax!);
    // re-sort by effective price when sale prices matter
    if (filters.sort === "price_asc") list.sort((a, b) => effectivePrice(a) - effectivePrice(b));
    if (filters.sort === "price_desc") list.sort((a, b) => effectivePrice(b) - effectivePrice(a));

    const perPage = Math.min(filters.perPage ?? 12, 48);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const page = Math.min(Math.max(1, filters.page ?? 1), totalPages);
    return { products: list.slice((page - 1) * perPage, page * perPage), total, page, perPage, totalPages };
  }

  async getProductBySlug(slug: string): Promise<Product | null> {
    const { data, error } = await this.publicClient
      .from("products").select(PRODUCT_SELECT).eq("slug", slug).eq("is_active", true).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? sortJoined(data as unknown as Product) : null;
  }

  async getRelatedProducts(product: Product, limit: number): Promise<Product[]> {
    const { data } = await this.publicClient
      .from("products").select(PRODUCT_SELECT)
      .eq("is_active", true).eq("gender", product.gender).neq("id", product.id)
      .order("created_at", { ascending: false }).limit(limit * 2);
    const list = ((data ?? []) as unknown as Product[]).map(sortJoined);
    list.sort((a, b) => {
      const sa = a.category_id === product.category_id ? 1 : 0;
      const sb = b.category_id === product.category_id ? 1 : 0;
      return sb - sa;
    });
    return list.slice(0, limit);
  }

  async adminListProducts(): Promise<Product[]> {
    const { data, error } = await this.adminClient
      .from("products").select(PRODUCT_SELECT).order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as Product[]).map(sortJoined);
  }

  async adminGetProduct(id: string): Promise<Product | null> {
    const { data, error } = await this.adminClient
      .from("products").select(PRODUCT_SELECT).eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? sortJoined(data as unknown as Product) : null;
  }

  async createProduct(input: ProductInput): Promise<Product> {
    const { data, error } = await this.adminClient.from("products").insert(input).select().single();
    if (error) throw new Error(error.message);
    return { ...(data as Product), images: [], variants: [] };
  }

  async updateProduct(id: string, input: ProductInput): Promise<Product> {
    const { data, error } = await this.adminClient.from("products").update(input).eq("id", id).select().single();
    if (error) throw new Error(error.message);
    return data as Product;
  }

  async setProductActive(id: string, active: boolean): Promise<void> {
    const { error } = await this.adminClient.from("products").update({ is_active: active }).eq("id", id);
    if (error) throw new Error(error.message);
  }

  async replaceVariants(productId: string, variants: VariantInput[]): Promise<ProductVariant[]> {
    const { error: delError } = await this.adminClient.from("product_variants").delete().eq("product_id", productId);
    if (delError) throw new Error(delError.message);
    if (!variants.length) return [];
    const rows = variants.map((v) => ({
      product_id: productId,
      sku: v.sku,
      size: v.size,
      color_name: v.color_name,
      color_hex: v.color_hex,
      stock_quantity: Math.max(0, Math.floor(v.stock_quantity)),
    }));
    const { data, error } = await this.adminClient.from("product_variants").insert(rows).select();
    if (error) throw new Error(error.message);
    return (data ?? []) as ProductVariant[];
  }

  async addProductImage(productId: string, image: Omit<ProductImage, "id" | "product_id">): Promise<ProductImage> {
    const { data, error } = await this.adminClient
      .from("product_images").insert({ ...image, product_id: productId }).select().single();
    if (error) throw new Error(error.message);
    return data as ProductImage;
  }

  async removeProductImage(productId: string, imageId: string): Promise<void> {
    const { error } = await this.adminClient
      .from("product_images").delete().eq("id", imageId).eq("product_id", productId);
    if (error) throw new Error(error.message);
  }

  async createCategory(input: Omit<Category, "id">): Promise<Category> {
    const { data, error } = await this.adminClient.from("categories").insert(input).select().single();
    if (error) throw new Error(error.message);
    return data as Category;
  }

  async updateCategory(id: string, input: Partial<Omit<Category, "id">>): Promise<Category> {
    const { data, error } = await this.adminClient.from("categories").update(input).eq("id", id).select().single();
    if (error) throw new Error(error.message);
    return data as Category;
  }

  async deleteCategory(id: string): Promise<{ ok: boolean; reason?: string }> {
    const { count } = await this.adminClient
      .from("products").select("id", { count: "exact", head: true }).eq("category_id", id);
    if ((count ?? 0) > 0) return { ok: false, reason: "category_in_use" };
    const { error } = await this.adminClient.from("categories").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  }

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const { data, error } = await this.publicClient.rpc("place_order", { payload: input });
    if (error) {
      const msg = error.message ?? "";
      if (msg.includes("EMPTY_CART")) return { ok: false, error: "empty_cart" };
      if (msg.includes("UNAVAILABLE")) return { ok: false, error: "unavailable", message: msg };
      if (msg.includes("VALIDATION")) return { ok: false, error: "validation", message: msg };
      return { ok: false, error: "internal", message: msg };
    }
    const result = data as { ok: boolean; order: Order };
    return { ok: true, order: result.order };
  }

  async getOrderByNumber(number: string): Promise<Order | null> {
    // Orders are not publicly readable; lookup uses the server client and the
    // caller must limit what is exposed (see order success page + cookie gate).
    const { data } = await this.adminClient
      .from("orders").select("*, items:order_items(*)").eq("order_number", number).maybeSingle();
    return (data as Order) ?? null;
  }

  async adminListOrders(status?: OrderStatus): Promise<Order[]> {
    let q = this.adminClient.from("orders").select("*, items:order_items(*)").order("created_at", { ascending: false });
    if (status) q = q.eq("order_status", status);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as Order[];
  }

  async adminGetOrder(id: string): Promise<Order | null> {
    const { data } = await this.adminClient.from("orders").select("*, items:order_items(*)").eq("id", id).maybeSingle();
    return (data as Order) ?? null;
  }

  async adminSetOrderStatus(id: string, status: OrderStatus): Promise<Order> {
    if (status === "cancelled") {
      const { data, error } = await this.adminClient.rpc("cancel_order", { p_order_id: id });
      if (error) throw new Error(error.message);
      return data as Order;
    }
    // A cancelled order has already had its stock returned. Re-activation must
    // re-check availability and rebuild the reservation atomically.
    const current = await this.adminGetOrder(id);
    if (current?.order_status === "cancelled") {
      const { data, error } = await this.adminClient.rpc("reactivate_order", {
        p_order_id: id,
        p_status: status,
      });
      if (error) {
        throw new Error(error.message.includes("UNAVAILABLE") ? "INSUFFICIENT_STOCK" : error.message);
      }
      return data as Order;
    }
    const { data, error } = await this.adminClient
      .from("orders").update({ order_status: status }).eq("id", id).select("*, items:order_items(*)").single();
    if (error) {
      throw new Error(error.message.includes("RESERVATION_EXPIRED") ? "RESERVATION_EXPIRED" : error.message);
    }
    return data as Order;
  }

  async adminSetPaymentStatus(id: string, status: PaymentStatus): Promise<Order> {
    const { data, error } = await this.adminClient
      .from("orders").update({ payment_status: status }).eq("id", id).select("*, items:order_items(*)").single();
    if (error) throw new Error(error.message);
    return data as Order;
  }

  async adminSetOrderNotes(id: string, notes: string): Promise<Order> {
    const { data, error } = await this.adminClient
      .from("orders").update({ internal_notes: notes }).eq("id", id).select("*, items:order_items(*)").single();
    if (error) throw new Error(error.message);
    return data as Order;
  }

  async markTelegramResult(orderId: string, ok: boolean, error?: string): Promise<void> {
    await this.adminClient
      .from("orders")
      .update({ telegram_notified: ok, telegram_error: ok ? null : error ?? "unknown" })
      .eq("id", orderId);
  }

  async getSettings(): Promise<StoreSettings> {
    const { data } = await this.publicClient.from("store_settings").select("data").eq("id", 1).maybeSingle();
    return { ...demoSettings, ...((data?.data ?? {}) as Partial<StoreSettings>) };
  }

  async updateSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
    const current = await this.getSettings();
    const next = { ...current, ...patch };
    const { error } = await this.adminClient
      .from("store_settings").update({ data: next, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) throw new Error(error.message);
    return next;
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const { data: orders } = await this.adminClient.from("orders").select("order_status,total_uzs");
    const list = (orders ?? []) as { order_status: OrderStatus; total_uzs: number }[];
    const delivered = list.filter((o) => o.order_status === "delivered");
    const { count: lowStock } = await this.adminClient
      .from("product_variants").select("id", { count: "exact", head: true }).gt("stock_quantity", 0).lte("stock_quantity", 2);
    const { count: activeProducts } = await this.adminClient
      .from("products").select("id", { count: "exact", head: true }).eq("is_active", true);
    return {
      totalOrders: list.length,
      newOrders: list.filter((o) => o.order_status === "new").length,
      confirmedOrders: list.filter((o) => o.order_status === "confirmed").length,
      deliveredOrders: delivered.length,
      cancelledOrders: list.filter((o) => o.order_status === "cancelled").length,
      revenueUzs: delivered.reduce((s, o) => s + o.total_uzs, 0),
      lowStockVariants: lowStock ?? 0,
      activeProducts: activeProducts ?? 0,
    };
  }

  /* ---------------- Size guides ---------------- */

  private async loadGuides(productId?: string, categoryId?: string, activeOnly = false): Promise<SizeGuide[]> {
    let q = this.adminClient.from("size_guides").select("*, measurements:size_guide_measurements(*)");
    if (activeOnly) q = q.eq("is_active", true);
    if (productId) q = q.eq("product_id", productId);
    if (categoryId) q = q.eq("category_id", categoryId);
    const { data, error } = await q.order("name_ru");
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as SizeGuide[]).map((g) => ({
      ...g,
      measurements: sortSizeRows(g.measurements ?? []),
    }));
  }

  async listSizeGuides(productId?: string, categoryId?: string): Promise<SizeGuide[]> {
    // Anon reads are restricted by RLS to active guides for active products.
    // A saved guide targets EITHER a product OR a category, so both IDs must
    // be matched with OR — using two .eq() calls returned no rows at all.
    let q = this.publicClient
      .from("size_guides")
      .select("*, measurements:size_guide_measurements(*)")
      .eq("is_active", true);
    if (productId && categoryId) {
      q = q.or(`product_id.eq.${productId},category_id.eq.${categoryId}`);
    } else if (productId) {
      q = q.eq("product_id", productId);
    } else if (categoryId) {
      q = q.eq("category_id", categoryId);
    }
    const { data, error } = await q.order("name_ru");
    if (error) throw new Error(error.message);
    return ((data ?? []) as unknown as SizeGuide[]).map((g) => ({
      ...g,
      measurements: sortSizeRows(g.measurements ?? []),
    }));
  }

  async adminListSizeGuides(): Promise<SizeGuide[]> {
    return this.loadGuides();
  }

  async saveSizeGuide(input: SizeGuideInput): Promise<SizeGuide> {
    const payload = {
      product_id: input.product_id || null,
      category_id: input.category_id || null,
      name_ru: input.name_ru,
      name_uz: input.name_uz,
      garment_type: input.garment_type,
      fit_preference: input.fit_preference ?? null,
      stretch_percent: input.stretch_percent ?? null,
      fit_notes_ru: input.fit_notes_ru,
      fit_notes_uz: input.fit_notes_uz,
      is_active: input.is_active,
    };
    let guideId = input.id;
    if (guideId) {
      // An UPDATE that matches no row must not silently fall through to an
      // INSERT-like path: that would create orphaned measurements or a second
      // guide. Editing always keeps the original ID and owner.
      const { data: updated, error } = await this.adminClient
        .from("size_guides")
        .update(payload)
        .eq("id", guideId)
        .select("id");
      if (error) throw new Error(error.message);
      if (!updated?.length) throw new Error("Size guide not found");
      const { error: delError } = await this.adminClient
        .from("size_guide_measurements").delete().eq("guide_id", guideId);
      if (delError) throw new Error(delError.message);
    } else {
      // One owner = one guide. Editing an existing guide must reuse its ID;
      // creating a second guide for the same product/category would make the
      // storefront priority rule ambiguous.
      const existingQuery = payload.product_id
        ? this.adminClient.from("size_guides").select("id").eq("product_id", payload.product_id)
        : this.adminClient.from("size_guides").select("id").eq("category_id", payload.category_id);
      const { data: existing, error: existingError } = await existingQuery.limit(1);
      if (existingError) throw new Error(existingError.message);
      if (existing?.length) throw new Error("Size guide already exists for this product/category");
      const { data, error } = await this.adminClient.from("size_guides").insert(payload).select("id").single();
      if (error) throw new Error(error.message);
      guideId = (data as { id: string }).id;
    }
    if (input.measurements.length) {
      const rows = input.measurements.map((m, index) => ({
        guide_id: guideId,
        size_label: m.size_label,
        garment_chest_cm: m.garment_chest_cm,
        garment_waist_cm: m.garment_waist_cm,
        garment_hips_cm: m.garment_hips_cm,
        garment_length_cm: m.garment_length_cm,
        height_min_cm: m.height_min_cm,
        height_max_cm: m.height_max_cm,
        sort_order: m.sort_order || index,
      }));
      const { error } = await this.adminClient.from("size_guide_measurements").insert(rows);
      if (error) throw new Error(error.message);
    }
    const saved = (await this.loadGuides()).find((g) => g.id === guideId);
    if (!saved) throw new Error("Size guide not found after save");
    return saved;
  }

  async deleteSizeGuide(id: string): Promise<void> {
    const { error } = await this.adminClient.from("size_guides").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }

  /* ---------------- Outfits ---------------- */

  private async loadOutfits(slug?: string, activeOnly = false): Promise<Outfit[]> {
    let q = this.adminClient.from("outfits").select(OUTFIT_SELECT);
    if (slug) q = q.eq("slug", slug);
    if (activeOnly) q = q.eq("is_active", true);
    const { data, error } = await q.order("title_ru");
    if (error) throw new Error(error.message);
    const outfits = ((data ?? []) as unknown as Outfit[]).map((o) => ({
      ...o,
      items: [...(o.items ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    }));
    for (const outfit of outfits) {
      for (const item of outfit.items ?? []) {
        const nested = item.product as Product | null;
        if (nested) item.product = sortJoined(nested);
      }
    }
    return outfits;
  }

  async listOutfits(gender?: "women" | "men"): Promise<Outfit[]> {
    let q = this.publicClient.from("outfits").select(OUTFIT_SELECT).eq("is_active", true);
    if (gender) q = q.or(`gender.eq.${gender},gender.is.null`);
    const { data, error } = await q.order("title_ru");
    if (error) throw new Error(error.message);
    const outfits = ((data ?? []) as unknown as Outfit[]).map((o) => ({
      ...o,
      items: [...(o.items ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    }));
    for (const outfit of outfits) {
      for (const item of outfit.items ?? []) {
        const nested = item.product as Product | null;
        if (nested) item.product = sortJoined(nested);
      }
    }
    return outfits;
  }

  async getOutfitBySlug(slug: string): Promise<Outfit | null> {
    const { data, error } = await this.publicClient
      .from("outfits").select(OUTFIT_SELECT)
      .eq("slug", slug).eq("is_active", true).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const outfit = data as unknown as Outfit;
    outfit.items = [...(outfit.items ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    for (const item of outfit.items ?? []) {
      const nested = item.product as Product | null;
      if (nested) item.product = sortJoined(nested);
    }
    return outfit;
  }

  async adminListOutfits(): Promise<Outfit[]> {
    return this.loadOutfits();
  }

  async saveOutfit(input: OutfitInput): Promise<Outfit> {
    const payload = {
      slug: input.slug,
      title_ru: input.title_ru,
      title_uz: input.title_uz,
      description_ru: input.description_ru,
      description_uz: input.description_uz,
      gender: input.gender,
      season: input.season,
      style: input.style,
      is_active: input.is_active,
    };
    let outfitId = input.id;
    if (outfitId) {
      const { error } = await this.adminClient.from("outfits").update(payload).eq("id", outfitId);
      if (error) throw new Error(error.message);
      const { error: delError } = await this.adminClient.from("outfit_items").delete().eq("outfit_id", outfitId);
      if (delError) throw new Error(delError.message);
    } else {
      const { data, error } = await this.adminClient.from("outfits").insert(payload).select("id").single();
      if (error) throw new Error(error.message);
      outfitId = (data as { id: string }).id;
    }
    const productIds = [...new Set(input.product_ids)];
    if (productIds.length) {
      const rows = productIds.map((product_id, index) => ({
        outfit_id: outfitId,
        product_id,
        sort_order: index,
        is_required: index === 0,
      }));
      const { error } = await this.adminClient.from("outfit_items").insert(rows);
      if (error) throw new Error(error.message);
    }
    return (await this.loadOutfits()).find((o) => o.id === outfitId)!;
  }

  async deleteOutfit(id: string): Promise<void> {
    const { error } = await this.adminClient.from("outfits").delete().eq("id", id);
    if (error) throw new Error(error.message);
  }

  /* ---------------- Customer lists ---------------- */

  private async productsForIds(ids: string[]): Promise<Product[]> {
    if (!ids.length) return [];
    const { data, error } = await this.publicClient.from("products").select(PRODUCT_SELECT).in("id", ids);
    if (error) throw new Error(error.message);
    const byId = new Map(((data ?? []) as unknown as Product[]).map(sortJoined).map((p) => [p.id, p]));
    return ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
  }

  async getFavorites(customerKey: string): Promise<Product[]> {
    const { data } = await this.adminClient
      .from("customer_favorites").select("product_id").eq("customer_key", customerKey)
      .order("created_at", { ascending: false });
    return this.productsForIds((data ?? []).map((r) => r.product_id as string));
  }

  async setFavorite(customerKey: string, productId: string, favorite: boolean): Promise<void> {
    if (favorite) {
      const { error } = await this.adminClient
        .from("customer_favorites").upsert({ customer_key: customerKey, product_id: productId }, { onConflict: "customer_key,product_id" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await this.adminClient
        .from("customer_favorites").delete().eq("customer_key", customerKey).eq("product_id", productId);
      if (error) throw new Error(error.message);
    }
  }

  async getRecentlyViewed(customerKey: string, limit = 12): Promise<Product[]> {
    const { data } = await this.adminClient
      .from("recently_viewed").select("product_id").eq("customer_key", customerKey)
      .order("viewed_at", { ascending: false }).limit(limit);
    return this.productsForIds((data ?? []).map((r) => r.product_id as string));
  }

  async trackProductView(customerKey: string, productId: string): Promise<void> {
    const { error } = await this.adminClient
      .from("recently_viewed")
      .upsert({ customer_key: customerKey, product_id: productId, viewed_at: new Date().toISOString() }, { onConflict: "customer_key,product_id" });
    if (error) throw new Error(error.message);
  }

  async clearRecentlyViewed(customerKey: string): Promise<void> {
    const { error } = await this.adminClient.from("recently_viewed").delete().eq("customer_key", customerKey);
    if (error) throw new Error(error.message);
  }

  /* ---------------- Inventory journal ---------------- */

  async getInventoryMovements(variantId?: string): Promise<InventoryMovement[]> {
    let q = this.adminClient.from("inventory_movements").select("*");
    if (variantId) q = q.eq("variant_id", variantId);
    const { data, error } = await q.order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as InventoryMovement[];
  }

  async getInventoryReservations(orderId?: string): Promise<InventoryReservation[]> {
    let q = this.adminClient.from("inventory_reservations").select("*");
    if (orderId) q = q.eq("order_id", orderId);
    const { data, error } = await q.order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as InventoryReservation[];
  }

  async adjustInventory(variantId: string, delta: number, reason: string): Promise<void> {
    const { error } = await this.adminClient.rpc("adjust_inventory", {
      p_variant_id: variantId,
      p_delta: delta,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
  }

  async releaseExpiredReservations(): Promise<number> {
    const { data, error } = await this.adminClient.rpc("release_expired_reservations");
    if (error) throw new Error(error.message);
    return Number(data ?? 0);
  }

  /* ---------------- Order history + tracking ---------------- */

  async getOrderStatusHistory(orderId: string): Promise<OrderStatusEvent[]> {
    const { data, error } = await this.adminClient
      .from("order_status_history").select("*").eq("order_id", orderId).order("created_at");
    if (error) throw new Error(error.message);
    return (data ?? []) as OrderStatusEvent[];
  }

  async getOrderByAccessToken(token: string): Promise<TrackedOrder | null> {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
    const { data, error } = await this.adminClient
      .from("orders")
      .select(
        "id,order_number,order_status,total_uzs,created_at,items:order_items(id,product_name_snapshot,size_snapshot,color_snapshot,quantity,line_total_uzs)"
      )
      .eq("access_token", token)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;

    return data as TrackedOrder;
  }

  /* ---------------- Payments ---------------- */

  async getPayments(orderId: string): Promise<PaymentRecord[]> {
    const { data, error } = await this.adminClient
      .from("payments").select("*").eq("order_id", orderId).order("created_at");
    if (error) throw new Error(error.message);
    return (data ?? []) as PaymentRecord[];
  }

  async recordPayment(input: PaymentInput): Promise<PaymentRecord> {
    const { data: existing } = await this.adminClient
      .from("payments").select("*").eq("idempotency_key", input.idempotency_key).maybeSingle();
    if (existing) return existing as PaymentRecord;
    const { data, error } = await this.adminClient.from("payments").insert({
      order_id: input.order_id,
      provider: input.provider,
      amount_uzs: input.amount_uzs,
      idempotency_key: input.idempotency_key,
      external_id: input.external_id ?? null,
      status: "pending",
    }).select().single();
    if (error) throw new Error(error.message);
    return data as PaymentRecord;
  }

  async updatePaymentStatus(
    id: string,
    status: PaymentRecord["status"],
    externalId?: string | null
  ): Promise<PaymentRecord> {
    const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
    if (externalId) patch.external_id = externalId;
    if (status === "paid") patch.confirmed_at = patch.updated_at;
    const { data, error } = await this.adminClient.from("payments").update(patch).eq("id", id).select().single();
    if (error) throw new Error(error.message);
    if (status === "paid" || status === "refunded" || status === "partially_refunded") {
      const { error: orderError } = await this.adminClient
        .from("orders").update({ payment_status: status }).eq("id", (data as PaymentRecord).order_id);
      if (orderError) throw new Error(orderError.message);
    }
    return data as PaymentRecord;
  }
}
