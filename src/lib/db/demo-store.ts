import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  CatalogFilters,
  CatalogResult,
  Category,
  Gender,
  InventoryMovement,
  InventoryReservation,
  Order,
  OrderItem,
  OrderStatus,
  OrderStatusEvent,
  OutfitItem,
  PaymentRecord,
  PaymentStatus,
  Product,
  ProductImage,
  ProductVariant,
  SizeGuide,
  StoreSettings,
  Outfit,
} from "@/types";
import { effectivePrice } from "@/types";
import { generateOrderNumber } from "@/lib/utils";
import { matchesSizeGuide } from "@/lib/sizing/guides";
import { sortSizeRows } from "@/lib/sizing/sort";
import { buildDemoProducts, demoCategories, demoSettings } from "./seed";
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
 * File-backed DEMO repository for local development without Supabase.
 * All data is clearly labeled demo content. NOT for production:
 * on serverless hosts (Vercel) the filesystem is ephemeral — configure
 * Supabase for any real deployment.
 */

interface DemoDb {
  meta: { orderSeq: number };
  categories: Category[];
  products: Product[];
  orders: Order[];
  settings: StoreSettings;
  idempotency: Record<string, string>; // key -> order id
  sizeGuides: SizeGuide[];
  outfits: Outfit[];
  outfitItems: OutfitItem[];
  favorites: Record<string, string[]>; // customer key -> product ids
  recentlyViewed: Record<string, string[]>; // customer key -> product ids (newest first)
  inventoryMovements: InventoryMovement[];
  inventoryReservations: InventoryReservation[];
  orderStatusHistory: OrderStatusEvent[];
  payments: PaymentRecord[];
}

// DEMO_DATA_DIR lets tests isolate their data. Vercel's deployment filesystem
// is read-only, so public demo deployments fall back to the writable /tmp dir.
const DATA_DIR =
  process.env.DEMO_DATA_DIR ??
  (process.env.VERCEL
    ? path.join(os.tmpdir(), "clothes-demo-data")
    : path.join(process.cwd(), ".data"));
const DATA_FILE = path.join(DATA_DIR, "demo-db.json");

let cache: DemoDb | null = null;
/**
 * Next.js may load this module separately for pages, route handlers and server
 * actions. Track the on-disk stamp so a mutation performed in one module
 * instance is visible to the others instead of serving a stale in-memory copy.
 */
let cacheStamp: string | null = null;
let persistenceDisabled = false;

function fileStamp(): string | null {
  try {
    const stat = fs.statSync(DATA_FILE);
    return `${stat.mtimeMs}:${stat.size}`;
  } catch {
    return null;
  }
}

function freshDb(): DemoDb {
  return {
    meta: { orderSeq: 0 },
    categories: structuredClone(demoCategories),
    products: buildDemoProducts(),
    orders: [],
    settings: structuredClone(demoSettings),
    idempotency: {},
    sizeGuides: [],
    outfits: [],
    outfitItems: [],
    favorites: {},
    recentlyViewed: {},
    inventoryMovements: [],
    inventoryReservations: [],
    orderStatusHistory: [],
    payments: [],
  };
}

function load(): DemoDb {
  const stamp = fileStamp();
  if (cache && cacheStamp === stamp) return cache;
  try {
    if (stamp && fs.existsSync(DATA_FILE)) {
      const stored = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as Partial<DemoDb>;
      const defaults = freshDb();
      cache = {
        ...defaults,
        ...stored,
        meta: { ...defaults.meta, ...(stored.meta ?? {}) },
        settings: { ...defaults.settings, ...(stored.settings ?? {}) },
        sizeGuides: stored.sizeGuides ?? [],
        outfits: stored.outfits ?? [],
        outfitItems: stored.outfitItems ?? [],
        favorites: stored.favorites ?? {},
        recentlyViewed: stored.recentlyViewed ?? {},
        inventoryMovements: stored.inventoryMovements ?? [],
        inventoryReservations: stored.inventoryReservations ?? [],
        orderStatusHistory: stored.orderStatusHistory ?? [],
        payments: stored.payments ?? [],
      } as DemoDb;

      // Backfill tracking tokens/history for orders created before upgrade.
      let repaired = false;
      cache.orders = (cache.orders ?? []).map((order) => {
        if (order.access_token) return order;
        repaired = true;
        return { ...order, access_token: accessToken() };
      });
      for (const order of cache.orders) {
        if (cache.orderStatusHistory.some((event) => event.order_id === order.id)) continue;
        logStatusEvent(cache, order.id, null, order.order_status, "backfilled");
        repaired = true;
      }
      if (repaired) persist();
      else cacheStamp = stamp;
      return cache;
    }
  } catch {
    // corrupted file -> reseed
  }
  cache = freshDb();
  persist();
  return cache;
}

function persist() {
  if (!cache || persistenceDisabled) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    // Atomic replace so readers in other module instances never parse a
    // half-written demo database.
    const tempFile = `${DATA_FILE}.tmp-${process.pid}`;
    fs.writeFileSync(tempFile, JSON.stringify(cache, null, 2), "utf8");
    fs.renameSync(tempFile, DATA_FILE);
    cacheStamp = fileStamp();
  } catch {
    // Read-only serverless filesystems: keep the demo usable in memory only
    // instead of throwing a server exception on every mutation.
    persistenceDisabled = true;
  }
}

/** Serialize mutations so concurrent checkouts cannot interleave. */
let lock: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => T): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.catch(() => undefined);
  return run;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function accessToken(): string {
  return randomUUID();
}

function logMovement(
  db: DemoDb,
  variantId: string,
  delta: number,
  reason: string,
  orderId: string | null = null
) {
  db.inventoryMovements.push({
    id: uid("mov"),
    variant_id: variantId,
    delta,
    reason,
    order_id: orderId,
    actor_id: null,
    actor_name: "system",
    created_at: new Date().toISOString(),
  });
}

function logStatusEvent(
  db: DemoDb,
  orderId: string,
  from: string | null,
  to: string,
  note: string | null = null
) {
  db.orderStatusHistory.push({
    id: uid("oev"),
    order_id: orderId,
    from_status: from,
    to_status: to,
    note,
    actor_id: null,
    actor_name: "admin",
    created_at: new Date().toISOString(),
  });
}

function attachCategory(db: DemoDb, p: Product): Product {
  return { ...p, category: db.categories.find((c) => c.id === p.category_id) };
}

function matchesFilters(p: Product, f: CatalogFilters, db: DemoDb): boolean {
  if (!p.is_active) return false;
  if (f.gender && p.gender !== f.gender) return false;
  if (f.category) {
    const cat = db.categories.find((c) => c.id === p.category_id);
    if (!cat || cat.slug !== f.category) return false;
  }
  if (f.featured && !p.is_featured) return false;
  const variants = p.variants ?? [];
  if (f.size && !variants.some((v) => v.size === f.size && v.stock_quantity > 0)) return false;
  if (f.color && !variants.some((v) => v.color_hex.toLowerCase() === f.color!.toLowerCase() && v.stock_quantity > 0)) return false;
  if (f.inStockOnly && variants.every((v) => v.stock_quantity <= 0)) return false;
  const price = effectivePrice(p);
  if (f.priceMin != null && price < f.priceMin) return false;
  if (f.priceMax != null && price > f.priceMax) return false;
  if (f.search) {
    const q = f.search.trim().toLowerCase();
    const hay = `${p.name_ru} ${p.name_uz} ${p.description_ru} ${p.description_uz}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export class DemoRepository implements StoreRepository {
  readonly mode = "demo" as const;

  async listCategories(gender?: Gender): Promise<Category[]> {
    const db = load();
    return db.categories
      .filter((c) => c.is_active && (!gender || c.gender === gender))
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  async adminListCategories(): Promise<Category[]> {
    const db = load();
    return [...db.categories].sort(
      (a, b) => a.gender.localeCompare(b.gender) || a.sort_order - b.sort_order
    );
  }

  async getVariantSnapshots(variantIds: string[]) {
    const db = load();
    const result = [];
    for (const id of variantIds) {
      for (const p of db.products) {
        const v = (p.variants ?? []).find((x) => x.id === id);
        if (v) {
          result.push({
            variantId: v.id,
            productId: p.id,
            slug: p.slug,
            active: p.is_active,
            name_ru: p.name_ru,
            name_uz: p.name_uz,
            image: p.images?.[0]?.url ?? null,
            size: v.size,
            color_name: v.color_name,
            color_hex: v.color_hex,
            stock: v.stock_quantity,
            unitPrice: effectivePrice(p),
          });
          break;
        }
      }
    }
    return result;
  }

  async listProducts(filters: CatalogFilters): Promise<CatalogResult> {
    const db = load();
    const list = db.products.filter((p) => matchesFilters(p, filters, db));
    switch (filters.sort) {
      case "price_asc":
        list.sort((a, b) => effectivePrice(a) - effectivePrice(b));
        break;
      case "price_desc":
        list.sort((a, b) => effectivePrice(b) - effectivePrice(a));
        break;
      default:
        list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    const perPage = Math.min(filters.perPage ?? 12, 48);
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const page = Math.min(Math.max(1, filters.page ?? 1), totalPages);
    const products = list.slice((page - 1) * perPage, page * perPage).map((p) => attachCategory(db, p));
    return { products, total, page, perPage, totalPages };
  }

  async getProductBySlug(slug: string): Promise<Product | null> {
    const db = load();
    const p = db.products.find((x) => x.slug === slug && x.is_active);
    return p ? attachCategory(db, p) : null;
  }

  async getRelatedProducts(product: Product, limit: number): Promise<Product[]> {
    const db = load();
    return db.products
      .filter((p) => p.is_active && p.id !== product.id && p.gender === product.gender)
      .sort((a, b) => {
        const sameCatA = a.category_id === product.category_id ? 1 : 0;
        const sameCatB = b.category_id === product.category_id ? 1 : 0;
        return sameCatB - sameCatA || b.created_at.localeCompare(a.created_at);
      })
      .slice(0, limit)
      .map((p) => attachCategory(db, p));
  }

  async adminListProducts(): Promise<Product[]> {
    const db = load();
    return [...db.products]
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((p) => attachCategory(db, p));
  }

  async adminGetProduct(id: string): Promise<Product | null> {
    const db = load();
    const p = db.products.find((x) => x.id === id);
    return p ? attachCategory(db, p) : null;
  }

  async createProduct(input: ProductInput): Promise<Product> {
    return withLock(() => {
      const db = load();
      const now = new Date().toISOString();
      const product: Product = {
        id: uid("p"),
        slug: input.slug || uid("product"),
        ...input,
        is_demo: false,
        created_at: now,
        updated_at: now,
        images: [],
        variants: [],
      };
      db.products.push(product);
      persist();
      return attachCategory(db, product);
    });
  }

  async updateProduct(id: string, input: ProductInput): Promise<Product> {
    return withLock(() => {
      const db = load();
      const p = db.products.find((x) => x.id === id);
      if (!p) throw new Error("Product not found");
      Object.assign(p, input, { updated_at: new Date().toISOString() });
      persist();
      return attachCategory(db, p);
    });
  }

  async setProductActive(id: string, active: boolean): Promise<void> {
    return withLock(() => {
      const db = load();
      const p = db.products.find((x) => x.id === id);
      if (!p) throw new Error("Product not found");
      p.is_active = active;
      p.updated_at = new Date().toISOString();
      persist();
    });
  }

  async replaceVariants(productId: string, variants: VariantInput[]): Promise<ProductVariant[]> {
    return withLock(() => {
      const db = load();
      const p = db.products.find((x) => x.id === productId);
      if (!p) throw new Error("Product not found");
      p.variants = variants.map((v) => ({
        id: v.id || uid("v"),
        product_id: productId,
        sku: v.sku,
        size: v.size,
        color_name: v.color_name,
        color_hex: v.color_hex,
        stock_quantity: Math.max(0, Math.floor(v.stock_quantity)),
      }));
      p.updated_at = new Date().toISOString();
      persist();
      return p.variants;
    });
  }

  async addProductImage(productId: string, image: Omit<ProductImage, "id" | "product_id">): Promise<ProductImage> {
    return withLock(() => {
      const db = load();
      const p = db.products.find((x) => x.id === productId);
      if (!p) throw new Error("Product not found");
      const img: ProductImage = { ...image, id: uid("img"), product_id: productId };
      p.images = [...(p.images ?? []), img];
      persist();
      return img;
    });
  }

  async removeProductImage(productId: string, imageId: string): Promise<void> {
    return withLock(() => {
      const db = load();
      const p = db.products.find((x) => x.id === productId);
      if (!p) return;
      p.images = (p.images ?? []).filter((i) => i.id !== imageId);
      persist();
    });
  }

  async createCategory(input: Omit<Category, "id">): Promise<Category> {
    return withLock(() => {
      const db = load();
      const cat: Category = { ...input, id: uid("cat") };
      db.categories.push(cat);
      persist();
      return cat;
    });
  }

  async updateCategory(id: string, input: Partial<Omit<Category, "id">>): Promise<Category> {
    return withLock(() => {
      const db = load();
      const cat = db.categories.find((c) => c.id === id);
      if (!cat) throw new Error("Category not found");
      Object.assign(cat, input);
      persist();
      return cat;
    });
  }

  async deleteCategory(id: string): Promise<{ ok: boolean; reason?: string }> {
    return withLock(() => {
      const db = load();
      if (db.products.some((p) => p.category_id === id)) {
        return { ok: false, reason: "category_in_use" };
      }
      db.categories = db.categories.filter((c) => c.id !== id);
      persist();
      return { ok: true };
    });
  }

  /**
   * Atomic order creation: prices read from the store, stock checked and
   * decremented under a single lock; idempotency key prevents duplicates.
   */
  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    return withLock(() => {
      const db = load();

      const existingId = db.idempotency[input.idempotency_key];
      if (existingId) {
        const existing = db.orders.find((o) => o.id === existingId);
        if (existing) {
          const existingPhone = existing.customer_phone.replace(/\D/g, "");
          const submittedPhone = input.customer_phone.replace(/\D/g, "");
          if (existingPhone !== submittedPhone) {
            return { ok: false, error: "validation", message: "idempotency_conflict" };
          }
          return { ok: true, order: existing };
        }
      }

      if (!input.items.length) return { ok: false, error: "empty_cart" };

      // A direct client can send the same variant several times. Reserve the
      // SUM, not each line separately, otherwise two 3-unit lines would pass a
      // 4-unit stock check and oversell by 2. This mirrors place_order(), which
      // aggregates repeated variant_ids before locking and decrementing stock.
      const quantities = new Map<string, number>();
      for (const item of input.items) {
        if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
          return { ok: false, error: "validation", message: "Invalid quantity" };
        }
        quantities.set(item.variant_id, (quantities.get(item.variant_id) ?? 0) + item.quantity);
      }

      const lines: OrderItem[] = [];
      let subtotal = 0;

      for (const [variantId, quantity] of quantities) {
        if (quantity > 20) {
          return { ok: false, error: "validation", message: "Invalid quantity" };
        }
        let found: { product: Product; variant: ProductVariant } | null = null;
        for (const p of db.products) {
          const v = (p.variants ?? []).find((x) => x.id === variantId);
          if (v) {
            found = { product: p, variant: v };
            break;
          }
        }
        if (!found || !found.product.is_active) {
          return { ok: false, error: "unavailable", message: "Product unavailable" };
        }
        const { product, variant } = found;
        if (variant.stock_quantity < quantity) {
          return { ok: false, error: "unavailable", message: `Insufficient stock for ${variant.sku}` };
        }
        const unit = effectivePrice(product);
        const lineTotal = unit * quantity;
        subtotal += lineTotal;
        lines.push({
          id: uid("oi"),
          order_id: "",
          product_id: product.id,
          variant_id: variant.id,
          product_name_snapshot: input.locale === "uz" ? product.name_uz : product.name_ru,
          sku_snapshot: variant.sku,
          size_snapshot: variant.size,
          color_snapshot: variant.color_name,
          image_snapshot: product.images?.[0]?.url ?? null,
          quantity,
          unit_price_uzs: unit,
          line_total_uzs: lineTotal,
        });
      }

      // Shipping fee from configured methods (null = after confirmation)
      const method = db.settings.shipping_methods.find((m) => m.id === input.delivery_type && m.is_active);
      if (!method) return { ok: false, error: "validation", message: "Unknown delivery method" };
      const deliveryFee = method.fee_uzs;

      const orderId = uid("ord");

      // Decrement stock atomically (all checks passed) and journal it.
      for (const line of lines) {
        for (const p of db.products) {
          const v = (p.variants ?? []).find((x) => x.id === line.variant_id);
          if (v) {
            v.stock_quantity -= line.quantity;
            logMovement(db, v.id, -line.quantity, "order_reserved", orderId);
            break;
          }
        }
      }

      db.meta.orderSeq += 1;
      const now = new Date().toISOString();
      const order: Order = {
        id: orderId,
        order_number: generateOrderNumber(db.meta.orderSeq),
        customer_name: input.customer_name,
        customer_phone: input.customer_phone,
        delivery_region: input.delivery_region,
        delivery_city: input.delivery_city,
        delivery_address: input.delivery_address,
        delivery_type: input.delivery_type,
        customer_comment: input.customer_comment,
        payment_preference: input.payment_preference,
        subtotal_uzs: subtotal,
        delivery_fee_uzs: deliveryFee,
        total_uzs: subtotal + (deliveryFee ?? 0),
        order_status: "new",
        payment_status: "awaiting_confirmation",
        internal_notes: null,
        telegram_notified: false,
        telegram_error: null,
        access_token: accessToken(),
        locale: input.locale,
        created_at: now,
        updated_at: now,
        items: lines.map((l) => ({ ...l, order_id: orderId })),
      };
      db.orders.push(order);
      db.idempotency[input.idempotency_key] = orderId;

      const ttlMinutes = Number(db.settings.reservation_ttl_minutes ?? 30);
      const expiresAt = new Date(Date.now() + Math.max(1, ttlMinutes) * 60_000).toISOString();
      for (const line of lines) {
        db.inventoryReservations.push({
          id: uid("res"),
          order_id: orderId,
          variant_id: line.variant_id,
          quantity: line.quantity,
          status: "active",
          expires_at: expiresAt,
          created_at: now,
          released_at: null,
        });
      }
      logStatusEvent(db, orderId, null, "new");
      const provider = (["on_confirmation", "click", "payme"].includes(input.payment_preference)
        ? input.payment_preference
        : "on_confirmation") as PaymentRecord["provider"];
      db.payments.push({
        id: uid("pay"),
        order_id: orderId,
        provider,
        amount_uzs: order.total_uzs,
        status: "pending",
        external_id: null,
        idempotency_key: `order:${orderId}`,
        created_at: now,
        updated_at: now,
        confirmed_at: null,
      });
      persist();
      return { ok: true, order };
    });
  }

  async getOrderByNumber(number: string): Promise<Order | null> {
    const db = load();
    return db.orders.find((o) => o.order_number === number) ?? null;
  }

  async adminListOrders(status?: OrderStatus): Promise<Order[]> {
    const db = load();
    return db.orders
      .filter((o) => !status || o.order_status === status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async adminGetOrder(id: string): Promise<Order | null> {
    const db = load();
    return db.orders.find((o) => o.id === id) ?? null;
  }

  async adminSetOrderStatus(id: string, status: OrderStatus): Promise<Order> {
    return withLock(() => {
      const db = load();
      const order = db.orders.find((o) => o.id === id);
      if (!order) throw new Error("Order not found");
      const previous = order.order_status;
      if (previous === status) return order;
      const now = new Date().toISOString();
      const wasCancelled = previous === "cancelled";

      // Re-reserving a cancelled order must never oversell: validate first.
      if (wasCancelled && status !== "cancelled") {
        for (const item of order.items ?? []) {
          let available = false;
          for (const p of db.products) {
            const v = (p.variants ?? []).find((x) => x.id === item.variant_id);
            if (v) {
              available = v.stock_quantity >= item.quantity;
              break;
            }
          }
          if (!available) throw new Error("INSUFFICIENT_STOCK");
        }
      }

      // Never move an active order forward after its reservation expired and
      // its stock was returned to the shelves.
      if (
        !wasCancelled &&
        ["confirmed", "packed", "shipped", "delivered"].includes(status)
      ) {
        for (const item of order.items ?? []) {
          const reserved = db.inventoryReservations.some(
            (r) =>
              r.order_id === order.id &&
              r.variant_id === item.variant_id &&
              r.status === "active" &&
              (!r.expires_at || new Date(r.expires_at).getTime() > Date.now())
          );
          if (!reserved) throw new Error("RESERVATION_EXPIRED");
        }
      }

      order.order_status = status;
      order.updated_at = now;

      if (status === "cancelled" && !wasCancelled) {
        for (const item of order.items ?? []) {
          for (const p of db.products) {
            const v = (p.variants ?? []).find((x) => x.id === item.variant_id);
            if (v) {
              v.stock_quantity += item.quantity;
              logMovement(db, v.id, item.quantity, "order_cancelled", order.id);
              break;
            }
          }
        }
        for (const reservation of db.inventoryReservations) {
          if (reservation.order_id === order.id && reservation.status === "active") {
            reservation.status = "released";
            reservation.released_at = now;
          }
        }
      }

      if (wasCancelled && status !== "cancelled") {
        const expiresAt = new Date(Date.now() + Math.max(1, Number(db.settings.reservation_ttl_minutes ?? 30)) * 60_000).toISOString();
        for (const item of order.items ?? []) {
          for (const p of db.products) {
            const v = (p.variants ?? []).find((x) => x.id === item.variant_id);
            if (v) {
              v.stock_quantity -= item.quantity;
              logMovement(db, v.id, -item.quantity, "order_reactivated", order.id);
              db.inventoryReservations.push({
                id: uid("res"),
                order_id: order.id,
                variant_id: v.id,
                quantity: item.quantity,
                status: "active",
                expires_at: expiresAt,
                created_at: now,
                released_at: null,
              });
              break;
            }
          }
        }
      }

      if (status === "delivered") {
        for (const reservation of db.inventoryReservations) {
          if (reservation.order_id === order.id && reservation.status === "active") {
            reservation.status = "fulfilled";
            reservation.released_at = now;
          }
        }
      }
      logStatusEvent(db, order.id, previous, status);
      persist();
      return order;
    });
  }

  async adminSetPaymentStatus(id: string, status: PaymentStatus): Promise<Order> {
    return withLock(() => {
      const db = load();
      const order = db.orders.find((o) => o.id === id);
      if (!order) throw new Error("Order not found");
      const previous = order.payment_status;
      if (previous === status) return order;
      order.payment_status = status;
      order.updated_at = new Date().toISOString();
      logStatusEvent(db, id, previous, status, "payment_status");
      if (status === "paid" || status === "refunded" || status === "partially_refunded") {
        const payment = db.payments.find((p) => p.order_id === id);
        if (payment) {
          payment.status = status;
          payment.updated_at = order.updated_at;
          if (status === "paid") payment.confirmed_at = order.updated_at;
        }
      }
      persist();
      return order;
    });
  }

  async adminSetOrderNotes(id: string, notes: string): Promise<Order> {
    return withLock(() => {
      const db = load();
      const order = db.orders.find((o) => o.id === id);
      if (!order) throw new Error("Order not found");
      order.internal_notes = notes;
      order.updated_at = new Date().toISOString();
      persist();
      return order;
    });
  }

  async markTelegramResult(orderId: string, ok: boolean, error?: string): Promise<void> {
    return withLock(() => {
      const db = load();
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) return;
      order.telegram_notified = ok;
      order.telegram_error = ok ? null : error ?? "unknown";
      persist();
    });
  }

  async getSettings(): Promise<StoreSettings> {
    return load().settings;
  }

  async updateSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
    return withLock(() => {
      const db = load();
      db.settings = { ...db.settings, ...patch };
      persist();
      return db.settings;
    });
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const db = load();
    const orders = db.orders;
    const delivered = orders.filter((o) => o.order_status === "delivered");
    const threshold = Number(db.settings.low_stock_threshold ?? 3);
    return {
      totalOrders: orders.length,
      newOrders: orders.filter((o) => o.order_status === "new").length,
      confirmedOrders: orders.filter((o) => o.order_status === "confirmed").length,
      deliveredOrders: delivered.length,
      cancelledOrders: orders.filter((o) => o.order_status === "cancelled").length,
      revenueUzs: delivered.reduce((s, o) => s + o.total_uzs, 0),
      lowStockVariants: db.products.reduce(
        (s, p) => s + (p.variants ?? []).filter((v) => v.stock_quantity > 0 && v.stock_quantity <= threshold).length,
        0
      ),
      activeProducts: db.products.filter((p) => p.is_active).length,
    };
  }

  /* ---------------- Size guides ---------------- */

  async listSizeGuides(productId?: string, categoryId?: string): Promise<SizeGuide[]> {
    const db = load();
    return db.sizeGuides
      .filter((g) => matchesSizeGuide(g, productId, categoryId))
      .map((g) => ({ ...g, measurements: sortSizeRows(g.measurements ?? []) }));
  }

  async adminListSizeGuides(): Promise<SizeGuide[]> {
    const db = load();
    return db.sizeGuides.map((g) => ({ ...g, measurements: sortSizeRows(g.measurements ?? []) }));
  }

  async saveSizeGuide(input: SizeGuideInput): Promise<SizeGuide> {
    return withLock(() => {
      const db = load();
      const existing = input.id ? db.sizeGuides.find((g) => g.id === input.id) : undefined;
      if (input.id && !existing) throw new Error("Size guide not found");
      if (!existing) {
        const duplicate = db.sizeGuides.find(
          (g) =>
            input.product_id
              ? g.product_id === input.product_id
              : Boolean(input.category_id) && g.category_id === input.category_id
        );
        if (duplicate) throw new Error("Size guide already exists for this product/category");
      }
      const guideId = existing?.id ?? input.id ?? uid("guide");
      const measurements = input.measurements.map((m, index) => ({
        ...m,
        id: uid("measure"),
        guide_id: guideId,
        sort_order: m.sort_order || index,
      }));
      const guide: SizeGuide = {
        id: guideId,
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
        measurements,
      };
      if (existing) Object.assign(existing, guide);
      else db.sizeGuides.push(guide);
      persist();
      return guide;
    });
  }

  async deleteSizeGuide(id: string): Promise<void> {
    return withLock(() => {
      const db = load();
      db.sizeGuides = db.sizeGuides.filter((g) => g.id !== id);
      persist();
    });
  }

  /* ---------------- Outfits ---------------- */

  private attachOutfitItems(db: DemoDb, outfit: Outfit): Outfit {
    return {
      ...outfit,
      items: (db.products.length ? outfitItems(db, outfit.id) : [])
        .map((item) => ({ ...item, product: db.products.find((p) => p.id === item.product_id) }))
        .filter((item) => item.product),
    };
  }

  async listOutfits(gender?: "women" | "men"): Promise<Outfit[]> {
    const db = load();
    return db.outfits
      .filter((o) => o.is_active && (!gender || o.gender === gender || o.gender === null))
      .sort((a, b) => a.title_ru.localeCompare(b.title_ru))
      .map((o) => this.attachOutfitItems(db, o));
  }

  async getOutfitBySlug(slug: string): Promise<Outfit | null> {
    const db = load();
    const outfit = db.outfits.find((o) => o.slug === slug && o.is_active);
    return outfit ? this.attachOutfitItems(db, outfit) : null;
  }

  async adminListOutfits(): Promise<Outfit[]> {
    const db = load();
    return db.outfits.map((o) => this.attachOutfitItems(db, o));
  }

  async saveOutfit(input: OutfitInput): Promise<Outfit> {
    return withLock(() => {
      const db = load();
      const existing = input.id ? db.outfits.find((o) => o.id === input.id) : undefined;
      if (input.id && !existing) throw new Error("Outfit not found");
      if (db.outfits.some((o) => o.slug === input.slug && o.id !== existing?.id)) {
        throw new Error("SLUG_TAKEN");
      }
      const outfit: Outfit = {
        id: existing?.id ?? uid("look"),
        slug: input.slug,
        title_ru: input.title_ru,
        title_uz: input.title_uz,
        description_ru: input.description_ru,
        description_uz: input.description_uz,
        gender: input.gender,
        season: input.season,
        style: input.style,
        is_active: input.is_active,
        is_demo: existing?.is_demo ?? false,
      };
      if (existing) Object.assign(existing, outfit);
      else db.outfits.push(outfit);

      const productIds = [...new Set(input.product_ids)].filter((id) => db.products.some((p) => p.id === id));
      setOutfitItems(db, outfit.id, productIds);
      persist();
      return this.attachOutfitItems(db, outfit);
    });
  }

  async deleteOutfit(id: string): Promise<void> {
    return withLock(() => {
      const db = load();
      db.outfits = db.outfits.filter((o) => o.id !== id);
      removeOutfitItems(db, id);
      persist();
    });
  }

  /* ---------------- Customer lists ---------------- */

  private productsByIds(db: DemoDb, ids: string[]): Product[] {
    return ids
      .map((id) => db.products.find((p) => p.id === id && p.is_active))
      .filter((p): p is Product => Boolean(p))
      .map((p) => attachCategory(db, p));
  }

  async getFavorites(customerKey: string): Promise<Product[]> {
    const db = load();
    return this.productsByIds(db, db.favorites[customerKey] ?? []);
  }

  async setFavorite(customerKey: string, productId: string, favorite: boolean): Promise<void> {
    return withLock(() => {
      const db = load();
      const current = db.favorites[customerKey] ?? [];
      const next = favorite
        ? current.includes(productId)
          ? current
          : [productId, ...current]
        : current.filter((id) => id !== productId);
      db.favorites[customerKey] = next;
      persist();
    });
  }

  async getRecentlyViewed(customerKey: string, limit = 12): Promise<Product[]> {
    const db = load();
    return this.productsByIds(db, (db.recentlyViewed[customerKey] ?? []).slice(0, limit));
  }

  async trackProductView(customerKey: string, productId: string): Promise<void> {
    return withLock(() => {
      const db = load();
      if (!db.products.some((p) => p.id === productId && p.is_active)) return;
      const current = (db.recentlyViewed[customerKey] ?? []).filter((id) => id !== productId);
      db.recentlyViewed[customerKey] = [productId, ...current].slice(0, 30);
      persist();
    });
  }

  async clearRecentlyViewed(customerKey: string): Promise<void> {
    return withLock(() => {
      const db = load();
      db.recentlyViewed[customerKey] = [];
      persist();
    });
  }

  /* ---------------- Inventory journal ---------------- */

  async getInventoryMovements(variantId?: string): Promise<InventoryMovement[]> {
    const db = load();
    return db.inventoryMovements
      .filter((m) => !variantId || m.variant_id === variantId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async getInventoryReservations(orderId?: string): Promise<InventoryReservation[]> {
    const db = load();
    return db.inventoryReservations
      .filter((r) => !orderId || r.order_id === orderId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async adjustInventory(variantId: string, delta: number, reason: string): Promise<void> {
    return withLock(() => {
      if (!Number.isInteger(delta) || delta === 0) throw new Error("INVALID_DELTA");
      const db = load();
      for (const product of db.products) {
        const variant = (product.variants ?? []).find((v) => v.id === variantId);
        if (!variant) continue;
        if (variant.stock_quantity + delta < 0) throw new Error("INSUFFICIENT_STOCK");
        variant.stock_quantity += delta;
        logMovement(db, variantId, delta, reason || "manual_adjustment");
        persist();
        return;
      }
      throw new Error("VARIANT_NOT_FOUND");
    });
  }

  async releaseExpiredReservations(): Promise<number> {
    return withLock(() => {
      const db = load();
      const now = Date.now();
      const timestamp = new Date().toISOString();
      let released = 0;
      const ordersToCancel = new Set<string>();

      // Mirror release_expired_reservations(): fulfilled shipments keep their
      // deduction, orphan reservations are simply released, open orders are
      // cancelled so the cancellation path returns stock exactly once.
      for (const reservation of db.inventoryReservations) {
        if (
          reservation.status !== "active" ||
          !reservation.expires_at ||
          new Date(reservation.expires_at).getTime() >= now
        ) {
          continue;
        }
        const order = db.orders.find((o) => o.id === reservation.order_id);
        if (!order) {
          reservation.status = "released";
          reservation.released_at = timestamp;
          continue;
        }
        if (["shipped", "delivered", "cancelled"].includes(order.order_status)) {
          reservation.status = "fulfilled";
          reservation.released_at = timestamp;
          continue;
        }
        reservation.status = "expired";
        reservation.released_at = timestamp;
        released += 1;
        if (["new", "confirmed", "packed"].includes(order.order_status)) {
          ordersToCancel.add(order.id);
        }
      }

      for (const orderId of ordersToCancel) {
        const order = db.orders.find((o) => o.id === orderId);
        if (!order || ["shipped", "delivered", "cancelled"].includes(order.order_status)) continue;

        for (const reservation of db.inventoryReservations) {
          if (reservation.order_id !== orderId || reservation.status !== "active") continue;
          for (const product of db.products) {
            const variant = (product.variants ?? []).find((v) => v.id === reservation.variant_id);
            if (variant) {
              variant.stock_quantity += reservation.quantity;
              logMovement(db, variant.id, reservation.quantity, "reservation_expired", orderId);
              break;
            }
          }
          reservation.status = "expired";
          reservation.released_at = timestamp;
        }

        const previous = order.order_status;
        order.order_status = "cancelled";
        order.updated_at = timestamp;
        logStatusEvent(db, orderId, previous, "cancelled", "reservation_expired");
      }

      if (released) persist();
      return released;
    });
  }

  /* ---------------- Order history + tracking ---------------- */

  async getOrderStatusHistory(orderId: string): Promise<OrderStatusEvent[]> {
    const db = load();
    return db.orderStatusHistory
      .filter((e) => e.order_id === orderId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async getOrderByAccessToken(token: string): Promise<TrackedOrder | null> {
    const db = load();
    const order = db.orders.find((o) => o.access_token === token);
    if (!order) return null;

    // Whitelist the public tracking fields. This keeps the bearer token,
    // contact details and internal notes out of the page and client DTOs.
    return {
      id: order.id,
      order_number: order.order_number,
      order_status: order.order_status,
      total_uzs: order.total_uzs,
      created_at: order.created_at,
      items: (order.items ?? []).map((item) => ({
        id: item.id,
        product_name_snapshot: item.product_name_snapshot,
        size_snapshot: item.size_snapshot,
        color_snapshot: item.color_snapshot,
        quantity: item.quantity,
        line_total_uzs: item.line_total_uzs,
      })),
    };
  }

  /* ---------------- Payments ---------------- */

  async getPayments(orderId: string): Promise<PaymentRecord[]> {
    const db = load();
    return db.payments
      .filter((p) => p.order_id === orderId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async recordPayment(input: PaymentInput): Promise<PaymentRecord> {
    return withLock(() => {
      const db = load();
      const existing = db.payments.find((p) => p.idempotency_key === input.idempotency_key);
      if (existing) return existing;
      const order = db.orders.find((o) => o.id === input.order_id);
      if (!order) throw new Error("ORDER_NOT_FOUND");
      const now = new Date().toISOString();
      const payment: PaymentRecord = {
        id: uid("pay"),
        order_id: input.order_id,
        provider: input.provider,
        amount_uzs: input.amount_uzs,
        status: "pending",
        external_id: input.external_id ?? null,
        idempotency_key: input.idempotency_key,
        created_at: now,
        updated_at: now,
        confirmed_at: null,
      };
      db.payments.push(payment);
      persist();
      return payment;
    });
  }

  async updatePaymentStatus(
    id: string,
    status: PaymentRecord["status"],
    externalId?: string | null
  ): Promise<PaymentRecord> {
    return withLock(() => {
      const db = load();
      const payment = db.payments.find((p) => p.id === id);
      if (!payment) throw new Error("PAYMENT_NOT_FOUND");
      payment.status = status;
      payment.updated_at = new Date().toISOString();
      if (externalId) payment.external_id = externalId;
      if (status === "paid" && !payment.confirmed_at) payment.confirmed_at = payment.updated_at;
      const order = db.orders.find((o) => o.id === payment.order_id);
      if (order && status === "paid") {
        order.payment_status = "paid";
        order.updated_at = payment.updated_at;
        logStatusEvent(db, order.id, "awaiting_confirmation", "paid", "payment_status");
      }
      persist();
      return payment;
    });
  }
}

/** Outfit items are kept beside outfits in the demo file. */
function outfitItems(db: DemoDb, outfitId: string): OutfitItem[] {
  return (db.outfitItems ?? []).filter((item) => item.outfit_id === outfitId);
}

function setOutfitItems(db: DemoDb, outfitId: string, productIds: string[]) {
  const items = productIds.map((product_id, index) => ({
    id: uid("oitem"),
    outfit_id: outfitId,
    product_id,
    sort_order: index,
    is_required: index === 0,
  }));
  db.outfitItems = (db.outfitItems ?? []).filter((item) => item.outfit_id !== outfitId).concat(items);
}

function removeOutfitItems(db: DemoDb, outfitId: string) {
  db.outfitItems = (db.outfitItems ?? []).filter((item) => item.outfit_id !== outfitId);
}
