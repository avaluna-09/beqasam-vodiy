import type {
  CatalogFilters,
  CatalogResult,
  Category,
  Gender,
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  InventoryMovement,
  InventoryReservation,
  Outfit,
  OrderStatusEvent,
  PaymentRecord,
  Product,
  ProductImage,
  ProductVariant,
  SizeGuide,
  SizeGuideMeasurement,
  StoreSettings,
} from "@/types";

export interface CreateOrderInput {
  customer_name: string;
  customer_phone: string;
  delivery_region: string;
  delivery_city: string;
  delivery_address: string;
  delivery_type: string;
  customer_comment: string | null;
  payment_preference: string;
  locale: "ru" | "uz";
  idempotency_key: string;
  items: { variant_id: string; quantity: number }[];
}

export type CreateOrderResult =
  | { ok: true; order: Order }
  | { ok: false; error: "empty_cart" | "unavailable" | "validation" | "internal"; message?: string };

/** Minimal public projection returned by bearer-token order tracking. */
export interface TrackedOrder {
  id: string;
  order_number: string;
  order_status: OrderStatus;
  total_uzs: number;
  created_at: string;
  items: Pick<
    OrderItem,
    "id" | "product_name_snapshot" | "size_snapshot" | "color_snapshot" | "quantity" | "line_total_uzs"
  >[];
}

export type TrackedOrderHistoryEvent = Pick<OrderStatusEvent, "id" | "to_status" | "created_at">;

export interface ProductInput {
  slug?: string;
  name_ru: string;
  name_uz: string;
  description_ru: string;
  description_uz: string;
  category_id: string;
  gender: Gender;
  base_price_uzs: number;
  sale_price_uzs: number | null;
  is_active: boolean;
  is_featured: boolean;
}

export interface VariantInput {
  id?: string;
  sku: string;
  size: string;
  color_name: string;
  color_hex: string;
  stock_quantity: number;
}

export interface DashboardStats {
  totalOrders: number;
  newOrders: number;
  confirmedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  revenueUzs: number; // sum of delivered orders only (real records)
  lowStockVariants: number;
  activeProducts: number;
}

export interface SizeGuideInput {
  id?: string;
  product_id: string | null;
  category_id: string | null;
  name_ru: string;
  name_uz: string;
  garment_type: string;
  fit_preference?: "relaxed" | "regular" | "fitted" | null;
  /** Fabric stretch in percent; null/undefined means unknown and is treated as 0. */
  stretch_percent?: number | null;
  fit_notes_ru: string;
  fit_notes_uz: string;
  is_active: boolean;
  measurements: Omit<SizeGuideMeasurement, "id" | "guide_id">[];
}

export interface OutfitInput {
  id?: string;
  slug: string;
  title_ru: string;
  title_uz: string;
  description_ru: string;
  description_uz: string;
  gender: "women" | "men" | null;
  season: string;
  style: string;
  is_active: boolean;
  product_ids: string[];
}

export interface PaymentInput {
  order_id: string;
  provider: "on_confirmation" | "click" | "payme";
  amount_uzs: number;
  idempotency_key: string;
  external_id?: string | null;
}

export interface VariantSnapshot {
  variantId: string;
  productId: string;
  slug: string;
  active: boolean;
  name_ru: string;
  name_uz: string;
  image: string | null;
  size: string;
  color_name: string;
  color_hex: string;
  stock: number;
  unitPrice: number;
}

/**
 * Storage-agnostic repository. Two implementations:
 * - SupabaseRepository (production, PostgreSQL + RLS)
 * - DemoRepository (local development, file-backed, clearly labeled demo data)
 */
export interface StoreRepository {
  readonly mode: "supabase" | "demo";

  // Storefront reads (active products only)
  listCategories(gender?: Gender): Promise<Category[]>;
  getVariantSnapshots(variantIds: string[]): Promise<VariantSnapshot[]>;
  listProducts(filters: CatalogFilters): Promise<CatalogResult>;
  getProductBySlug(slug: string): Promise<Product | null>;
  getRelatedProducts(product: Product, limit: number): Promise<Product[]>;

  // Admin: products
  adminListCategories(): Promise<Category[]>;
  adminListProducts(): Promise<Product[]>;
  adminGetProduct(id: string): Promise<Product | null>;
  createProduct(input: ProductInput): Promise<Product>;
  updateProduct(id: string, input: ProductInput): Promise<Product>;
  setProductActive(id: string, active: boolean): Promise<void>;
  replaceVariants(productId: string, variants: VariantInput[]): Promise<ProductVariant[]>;
  addProductImage(productId: string, image: Omit<ProductImage, "id" | "product_id">): Promise<ProductImage>;
  removeProductImage(productId: string, imageId: string): Promise<void>;

  // Admin: categories
  createCategory(input: Omit<Category, "id">): Promise<Category>;
  updateCategory(id: string, input: Partial<Omit<Category, "id">>): Promise<Category>;
  deleteCategory(id: string): Promise<{ ok: boolean; reason?: string }>;

  // Orders
  createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
  getOrderByNumber(number: string): Promise<Order | null>;
  adminListOrders(status?: OrderStatus): Promise<Order[]>;
  adminGetOrder(id: string): Promise<Order | null>;
  adminSetOrderStatus(id: string, status: OrderStatus): Promise<Order>;
  adminSetPaymentStatus(id: string, status: PaymentStatus): Promise<Order>;
  adminSetOrderNotes(id: string, notes: string): Promise<Order>;
  markTelegramResult(orderId: string, ok: boolean, error?: string): Promise<void>;

  // Settings
  getSettings(): Promise<StoreSettings>;
  updateSettings(patch: Partial<StoreSettings>): Promise<StoreSettings>;

  // Dashboard
  getDashboardStats(): Promise<DashboardStats>;

  // Size guides (real measurements from DB). When both IDs are passed the
  // repository matches EITHER of them: a guide targets a product OR a category.
  listSizeGuides(productId?: string, categoryId?: string): Promise<SizeGuide[]>;
  adminListSizeGuides(): Promise<SizeGuide[]>;
  saveSizeGuide(input: SizeGuideInput): Promise<SizeGuide>;
  deleteSizeGuide(id: string): Promise<void>;

  // Outfits / Complete the look
  listOutfits(gender?: "women" | "men"): Promise<Outfit[]>;
  getOutfitBySlug(slug: string): Promise<Outfit | null>;
  adminListOutfits(): Promise<Outfit[]>;
  saveOutfit(input: OutfitInput): Promise<Outfit>;
  deleteOutfit(id: string): Promise<void>;

  // Customer lists (server-side storage keyed by a customer key)
  getFavorites(customerKey: string): Promise<Product[]>;
  setFavorite(customerKey: string, productId: string, favorite: boolean): Promise<void>;
  getRecentlyViewed(customerKey: string, limit?: number): Promise<Product[]>;
  trackProductView(customerKey: string, productId: string): Promise<void>;
  clearRecentlyViewed(customerKey: string): Promise<void>;

  // Inventory journal + reservations
  getInventoryMovements(variantId?: string): Promise<InventoryMovement[]>;
  getInventoryReservations(orderId?: string): Promise<InventoryReservation[]>;
  adjustInventory(variantId: string, delta: number, reason: string): Promise<void>;
  releaseExpiredReservations(): Promise<number>;

  // Order history + secure tracking
  getOrderStatusHistory(orderId: string): Promise<OrderStatusEvent[]>;
  getOrderByAccessToken(token: string): Promise<TrackedOrder | null>;

  // Payments
  getPayments(orderId: string): Promise<PaymentRecord[]>;
  recordPayment(input: PaymentInput): Promise<PaymentRecord>;
  updatePaymentStatus(
    id: string,
    status: PaymentRecord["status"],
    externalId?: string | null
  ): Promise<PaymentRecord>;
}
