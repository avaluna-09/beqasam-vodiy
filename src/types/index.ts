export type Gender = "women" | "men";
export type Locale = "ru" | "uz";

export * from "./chat";

export interface Category {
  id: string;
  slug: string;
  gender: Gender;
  name_ru: string;
  name_uz: string;
  sort_order: number;
  is_active: boolean;
  /** Default fit used by the size finder for products in this category. */
  fit_preference?: FitPreference | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  alt_ru: string;
  alt_uz: string;
  sort_order: number;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  size: string;
  color_name: string;
  color_hex: string;
  stock_quantity: number;
}

export interface Product {
  id: string;
  slug: string;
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
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  /** Optional merchandising metadata, used when the catalogue provides it. */
  style?: string | null;
  season?: string | null;
  color?: string | null;
  // joined
  images?: ProductImage[];
  variants?: ProductVariant[];
  category?: Category;
}

export function effectivePrice(p: Pick<Product, "base_price_uzs" | "sale_price_uzs">): number {
  return p.sale_price_uzs != null && p.sale_price_uzs > 0 && p.sale_price_uzs < p.base_price_uzs
    ? p.sale_price_uzs
    : p.base_price_uzs;
}

export function totalStock(p: Pick<Product, "variants">): number {
  return (p.variants ?? []).reduce((sum, v) => sum + Math.max(0, v.stock_quantity), 0);
}

export type OrderStatus = "new" | "confirmed" | "packed" | "shipped" | "delivered" | "cancelled";
export type PaymentStatus =
  | "pending"
  | "awaiting_confirmation"
  | "processing"
  | "paid"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded";

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  variant_id: string;
  product_name_snapshot: string;
  sku_snapshot: string;
  size_snapshot: string;
  color_snapshot: string;
  image_snapshot: string | null;
  quantity: number;
  unit_price_uzs: number;
  line_total_uzs: number;
}

export interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  delivery_region: string;
  delivery_city: string;
  delivery_address: string;
  delivery_type: string;
  customer_comment: string | null;
  payment_preference: string;
  subtotal_uzs: number;
  delivery_fee_uzs: number | null; // null = calculated after confirmation
  total_uzs: number;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  internal_notes: string | null;
  telegram_notified: boolean;
  telegram_error: string | null;
  /** Unguessable token used by the public order-tracking page. */
  access_token?: string;
  locale: Locale;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
}

export interface ShippingMethod {
  id: string;
  name_ru: string;
  name_uz: string;
  description_ru: string;
  description_uz: string;
  /** null fee means "calculated after confirmation" */
  fee_uzs: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface StoreSettings {
  tagline: string;
  announcement_ru: string;
  announcement_uz: string;
  announcement_enabled: boolean;
  contact_phone: string;
  telegram_url: string;
  instagram_url: string;
  business_address: string;
  working_hours: string;
  shipping_methods: ShippingMethod[];
  payment_methods: { id: string; name_ru: string; name_uz: string; enabled: boolean }[];
  size_guide_enabled: boolean;
  size_guide_ru: string;
  size_guide_uz: string;
  /** Minutes an unpaid order keeps its stock reserved. */
  reservation_ttl_minutes?: number;
  /** Variants with stock above zero and at or below this value are "low". */
  low_stock_threshold?: number;
}

export interface CartItem {
  productId: string;
  variantId: string;
  /** Merchandise SKU from product_variants; never invented on the client. */
  sku?: string;
  slug: string;
  name: string;
  image: string;
  size: string;
  color: string;
  colorHex: string;
  unitPrice: number;
  quantity: number;
  /** Stock snapshot for this exact variant (id/SKU/size/colour), when known. */
  stock?: number;
}

export interface CatalogFilters {
  gender?: Gender;
  category?: string; // category slug
  size?: string;
  color?: string;
  priceMin?: number;
  priceMax?: number;
  inStockOnly?: boolean;
  search?: string;
  sort?: "newest" | "price_asc" | "price_desc";
  featured?: boolean;
  page?: number;
  perPage?: number;
}

export interface CatalogResult {
  products: Product[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

/* ------------------------------------------------------------------ */
/* Full-stack upgrade entities (migration 0003)                        */
/* ------------------------------------------------------------------ */

export interface StaffProfile {
  user_id: string;
  display_name: string;
  phone: string | null;
  is_active: boolean;
}

export interface SizeGuide {
  id: string;
  product_id: string | null;
  category_id: string | null;
  name_ru: string;
  name_uz: string;
  garment_type: string;
  fit_notes_ru: string;
  fit_notes_uz: string;
  is_active: boolean;
  /** Optional default fit (relaxed/regular/fitted) for this garment. */
  fit_preference?: FitPreference | null;
  /** Fabric stretch in percent. Null/undefined means "unknown" and is treated as 0. */
  stretch_percent?: number | null;
  measurements?: SizeGuideMeasurement[];
}

export interface SizeGuideMeasurement {
  id: string;
  guide_id: string;
  size_label: string;
  garment_chest_cm: number | null;
  garment_waist_cm: number | null;
  garment_hips_cm: number | null;
  garment_length_cm: number | null;
  height_min_cm: number | null;
  height_max_cm: number | null;
  sort_order: number;
}

export type FitPreference = "relaxed" | "regular" | "fitted";

export interface SizeRecommendationInput {
  height_cm?: number;
  chest_cm?: number;
  waist_cm?: number;
  hips_cm?: number;
  fit: FitPreference;
  /** Variant sizes currently in stock for the selected colour, if known. */
  available_sizes?: string[];
}

export type SizeRecommendationStatus =
  | "recommended"
  | "approximate"
  | "no_fit"
  | "out_of_stock";

export interface SizeRecommendation {
  /** Empty for no_fit / out_of_stock results. */
  size: string;
  reason_ru: string;
  reason_uz: string;
  status: SizeRecommendationStatus;
  /** Retained for the UI badge on successful recommendations. */
  confidence: "recommended" | "approximate";
  measurements?: SizeGuideMeasurement;
}

export interface Outfit {
  id: string;
  slug: string;
  title_ru: string;
  title_uz: string;
  description_ru: string;
  description_uz: string;
  gender: Gender | null;
  season: string;
  style: string;
  is_active: boolean;
  is_demo: boolean;
  items?: OutfitItem[];
}

export interface OutfitItem {
  id: string;
  outfit_id: string;
  product_id: string;
  sort_order: number;
  is_required: boolean;
  product?: Product;
}

export interface InventoryMovement {
  id: string;
  variant_id: string;
  delta: number;
  reason: string;
  order_id: string | null;
  actor_id: string | null;
  actor_name: string;
  created_at: string;
}

export interface InventoryReservation {
  id: string;
  order_id: string;
  variant_id: string;
  quantity: number;
  status: "active" | "released" | "fulfilled" | "expired";
  expires_at: string | null;
  created_at: string;
  released_at: string | null;
}

export interface OrderStatusEvent {
  id: string;
  order_id: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  actor_id: string | null;
  actor_name: string;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  provider: "on_confirmation" | "click" | "payme";
  amount_uzs: number;
  status: Extract<
    PaymentStatus,
    "pending" | "processing" | "paid" | "failed" | "cancelled" | "refunded" | "partially_refunded"
  >;
  external_id: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
}

export interface PaymentEventRecord {
  id: string;
  payment_id: string;
  external_event_id: string;
  event_type: string;
  payload: unknown;
  signature_valid: boolean;
  created_at: string;
}