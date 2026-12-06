-- ============================================================
-- CLOTHES — initial schema
-- Run in Supabase SQL editor or via `supabase db push`.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- helper: admin check ----------
create table if not exists admin_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'admin',
  created_at timestamptz not null default now()
);

create or replace function is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from admin_roles where user_id = auth.uid());
$$;

-- ---------- categories ----------
create table categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  gender text not null check (gender in ('women', 'men')),
  name_ru text not null,
  name_uz text not null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (gender, slug)
);

-- ---------- products ----------
create table products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_ru text not null,
  name_uz text not null,
  description_ru text not null default '',
  description_uz text not null default '',
  category_id uuid not null references categories (id),
  gender text not null check (gender in ('women', 'men')),
  base_price_uzs bigint not null check (base_price_uzs > 0),
  sale_price_uzs bigint check (sale_price_uzs is null or (sale_price_uzs > 0 and sale_price_uzs < base_price_uzs)),
  is_active boolean not null default true,
  is_featured boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_gender_active_idx on products (gender, is_active, created_at desc);
create index products_category_idx on products (category_id);
create index products_featured_idx on products (is_featured) where is_featured;

-- ---------- product images ----------
create table product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products (id) on delete cascade,
  url text not null,
  alt_ru text not null default '',
  alt_uz text not null default '',
  sort_order int not null default 0
);
create index product_images_product_idx on product_images (product_id, sort_order);

-- ---------- variants ----------
create table product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products (id) on delete cascade,
  sku text not null unique,
  size text not null,
  color_name text not null,
  color_hex text not null,
  stock_quantity int not null default 0 check (stock_quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size, color_hex)
);
create index product_variants_product_idx on product_variants (product_id);

-- ---------- orders ----------
create sequence order_number_seq start 1;

create table orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  idempotency_key text not null unique,
  customer_name text not null,
  customer_phone text not null,
  delivery_region text not null,
  delivery_city text not null,
  delivery_address text not null,
  delivery_type text not null,
  customer_comment text,
  payment_preference text not null default 'on_confirmation',
  subtotal_uzs bigint not null check (subtotal_uzs >= 0),
  delivery_fee_uzs bigint check (delivery_fee_uzs is null or delivery_fee_uzs >= 0),
  total_uzs bigint not null check (total_uzs >= 0),
  order_status text not null default 'new'
    check (order_status in ('new', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled')),
  payment_status text not null default 'awaiting_confirmation'
    check (payment_status in ('pending', 'awaiting_confirmation', 'paid', 'refunded', 'failed')),
  internal_notes text,
  telegram_notified boolean not null default false,
  telegram_error text,
  locale text not null default 'ru' check (locale in ('ru', 'uz')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_status_idx on orders (order_status, created_at desc);
create index orders_created_idx on orders (created_at desc);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  product_id uuid not null,
  variant_id uuid not null,
  product_name_snapshot text not null,
  sku_snapshot text not null,
  size_snapshot text not null,
  color_snapshot text not null,
  image_snapshot text,
  quantity int not null check (quantity > 0 and quantity <= 20),
  unit_price_uzs bigint not null check (unit_price_uzs >= 0),
  line_total_uzs bigint not null check (line_total_uzs >= 0)
);
create index order_items_order_idx on order_items (order_id);

-- ---------- store settings (single row, jsonb) ----------
create table store_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into store_settings (id, data) values (1, '{}'::jsonb) on conflict do nothing;

-- ---------- updated_at triggers ----------
create or replace function touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger products_touch before update on products
  for each row execute function touch_updated_at();
create trigger variants_touch before update on product_variants
  for each row execute function touch_updated_at();
create trigger orders_touch before update on orders
  for each row execute function touch_updated_at();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table categories enable row level security;
alter table products enable row level security;
alter table product_images enable row level security;
alter table product_variants enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table store_settings enable row level security;
alter table admin_roles enable row level security;

-- Public reads: active storefront data only
create policy categories_public_read on categories
  for select using (is_active);
create policy products_public_read on products
  for select using (is_active);
create policy images_public_read on product_images
  for select using (exists (select 1 from products p where p.id = product_id and p.is_active));
create policy variants_public_read on product_variants
  for select using (exists (select 1 from products p where p.id = product_id and p.is_active));
create policy settings_public_read on store_settings
  for select using (true);

-- Admin full access
create policy categories_admin_all on categories for all using (is_admin()) with check (is_admin());
create policy products_admin_all on products for all using (is_admin()) with check (is_admin());
create policy images_admin_all on product_images for all using (is_admin()) with check (is_admin());
create policy variants_admin_all on product_variants for all using (is_admin()) with check (is_admin());
create policy orders_admin_all on orders for all using (is_admin()) with check (is_admin());
create policy order_items_admin_all on order_items for all using (is_admin()) with check (is_admin());
create policy settings_admin_write on store_settings for update using (is_admin()) with check (is_admin());
create policy admin_roles_admin_read on admin_roles for select using (is_admin());

-- Orders are NEVER publicly readable (personal data).
-- Order creation happens only through the security-definer function below.

-- ============================================================
-- Atomic checkout: place_order(payload jsonb)
-- Prices are read from the database, stock is locked and decremented
-- inside one transaction. Idempotency key prevents duplicate orders.
-- ============================================================
create or replace function order_to_json(o orders)
returns jsonb language sql stable as $$
  select to_jsonb(o) || jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(to_jsonb(i) order by i.id)
      from order_items i where i.order_id = o.id
    ), '[]'::jsonb)
  );
$$;

create or replace function place_order(payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_existing orders%rowtype;
  v_order_id uuid;
  v_seq bigint;
  v_subtotal bigint := 0;
  v_delivery_fee bigint;
  v_item record;
  v_elem jsonb;
  v_variant product_variants%rowtype;
  v_product products%rowtype;
  v_unit bigint;
  v_qty int;
  v_settings jsonb;
  v_method jsonb;
  v_order orders%rowtype;
begin
  -- Validate the payload before any privileged read. This function is callable
  -- by anon, so a malformed request must never surface a raw database error.
  if nullif(btrim(payload->>'idempotency_key'), '') is null then
    raise exception 'VALIDATION:idempotency_key' using errcode = 'P0001';
  end if;
  if nullif(btrim(payload->>'customer_name'), '') is null
     or nullif(btrim(payload->>'customer_phone'), '') is null
     or nullif(btrim(payload->>'delivery_region'), '') is null
     or nullif(btrim(payload->>'delivery_city'), '') is null
     or nullif(btrim(payload->>'delivery_address'), '') is null then
    raise exception 'VALIDATION:required_fields' using errcode = 'P0001';
  end if;
  if coalesce(payload->>'locale', 'ru') not in ('ru', 'uz') then
    raise exception 'VALIDATION:locale' using errcode = 'P0001';
  end if;
  if coalesce(payload->>'payment_preference', 'on_confirmation')
     not in ('on_confirmation', 'click', 'payme') then
    raise exception 'VALIDATION:payment_preference' using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(payload->'items', '[]'::jsonb)) <> 'array' then
    raise exception 'VALIDATION:items' using errcode = 'P0001';
  end if;
  if jsonb_array_length(payload->'items') = 0 then
    raise exception 'EMPTY_CART' using errcode = 'P0001';
  end if;

  for v_elem in select value from jsonb_array_elements(payload->'items') loop
    if nullif(v_elem->>'variant_id', '') is null
       or (v_elem->>'variant_id') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'VALIDATION:variant_id' using errcode = 'P0001';
    end if;
    if (v_elem->>'quantity') !~ '^[0-9]+$' then
      raise exception 'VALIDATION:bad_quantity' using errcode = 'P0001';
    end if;
  end loop;

  -- Idempotency replay is bound to the phone that created the order. Guessing
  -- a key alone must never disclose another customer's PII or tracking token.
  select * into v_existing from orders where idempotency_key = payload->>'idempotency_key';
  if found then
    if regexp_replace(coalesce(v_existing.customer_phone, ''), '\D', '', 'g')
       is distinct from regexp_replace(payload->>'customer_phone', '\D', '', 'g') then
      raise exception 'VALIDATION:idempotency_conflict' using errcode = 'P0001';
    end if;
    return jsonb_build_object('ok', true, 'order', order_to_json(v_existing));
  end if;

  -- Aggregate repeated SKUs and lock variants in a stable order to avoid
  -- deadlocks and under-counting reservations.
  for v_item in
    select (elem->>'variant_id')::uuid as variant_id,
           sum((elem->>'quantity')::int)::int as quantity
      from jsonb_array_elements(payload->'items') elem
     group by 1
     order by 1
  loop
    v_qty := v_item.quantity;
    if v_qty < 1 or v_qty > 20 then
      raise exception 'VALIDATION:bad_quantity' using errcode = 'P0001';
    end if;

    select * into v_variant from product_variants
      where id = v_item.variant_id
      for update;
    if not found then
      raise exception 'UNAVAILABLE:variant' using errcode = 'P0001';
    end if;

    select * into v_product from products where id = v_variant.product_id;
    if not found or not v_product.is_active then
      raise exception 'UNAVAILABLE:product' using errcode = 'P0001';
    end if;

    if v_variant.stock_quantity < v_qty then
      raise exception 'UNAVAILABLE:stock' using errcode = 'P0001';
    end if;

    v_unit := case
      when v_product.sale_price_uzs is not null and v_product.sale_price_uzs < v_product.base_price_uzs
      then v_product.sale_price_uzs else v_product.base_price_uzs end;
    v_subtotal := v_subtotal + v_unit * v_qty;
  end loop;

  -- Delivery fee from admin-configured methods (null = after confirmation)
  select data into v_settings from store_settings where id = 1;
  select m into v_method
    from jsonb_array_elements(coalesce(v_settings->'shipping_methods', '[]'::jsonb)) m
    where m->>'id' = payload->>'delivery_type' and (m->>'is_active')::boolean;
  if not found then
    raise exception 'VALIDATION:delivery_method' using errcode = 'P0001';
  end if;
  v_delivery_fee := nullif(v_method->>'fee_uzs', '')::bigint;

  -- Create order + items, decrement stock (same transaction)
  v_seq := nextval('order_number_seq');
  insert into orders (
    order_number, idempotency_key, customer_name, customer_phone,
    delivery_region, delivery_city, delivery_address, delivery_type,
    customer_comment, payment_preference, subtotal_uzs, delivery_fee_uzs, total_uzs,
    order_status, payment_status, locale
  ) values (
    'CL-' || lpad(v_seq::text, 6, '0'),
    payload->>'idempotency_key',
    payload->>'customer_name', payload->>'customer_phone',
    payload->>'delivery_region', payload->>'delivery_city',
    payload->>'delivery_address', payload->>'delivery_type',
    nullif(payload->>'customer_comment', ''),
    coalesce(payload->>'payment_preference', 'on_confirmation'),
    v_subtotal, v_delivery_fee, v_subtotal + coalesce(v_delivery_fee, 0),
    'new', 'awaiting_confirmation', coalesce(payload->>'locale', 'ru')
  ) returning * into v_order;

  for v_item in
    select (elem->>'variant_id')::uuid as variant_id,
           sum((elem->>'quantity')::int)::int as quantity
      from jsonb_array_elements(payload->'items') elem
     group by 1
     order by 1
  loop
    v_qty := v_item.quantity;
    select * into v_variant from product_variants where id = v_item.variant_id;
    select * into v_product from products where id = v_variant.product_id;
    v_unit := case
      when v_product.sale_price_uzs is not null and v_product.sale_price_uzs < v_product.base_price_uzs
      then v_product.sale_price_uzs else v_product.base_price_uzs end;

    insert into order_items (
      order_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
      size_snapshot, color_snapshot, image_snapshot, quantity, unit_price_uzs, line_total_uzs
    ) values (
      v_order.id, v_product.id, v_variant.id,
      case when payload->>'locale' = 'uz' then v_product.name_uz else v_product.name_ru end,
      v_variant.sku, v_variant.size, v_variant.color_name,
      (select url from product_images where product_id = v_product.id order by sort_order limit 1),
      v_qty, v_unit, v_unit * v_qty
    );

    update product_variants
      set stock_quantity = stock_quantity - v_qty
      where id = v_variant.id and stock_quantity >= v_qty;
    if not found then
      raise exception 'UNAVAILABLE:stock_race' using errcode = 'P0001';
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'order', order_to_json(v_order));
end;
$$;

-- Cancel order and release reserved stock exactly once
create or replace function cancel_order(p_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_item order_items%rowtype;
begin
  if not is_admin() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_order.order_status <> 'cancelled' then
    for v_item in select * from order_items where order_id = p_order_id loop
      update product_variants set stock_quantity = stock_quantity + v_item.quantity
        where id = v_item.variant_id;
    end loop;
    update orders set order_status = 'cancelled' where id = p_order_id;
  end if;
  select * into v_order from orders where id = p_order_id;
  return order_to_json(v_order);
end;
$$;

-- ============================================================
-- Storage bucket for product photos
-- ============================================================
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

create policy "product_images_public_read" on storage.objects
  for select using (bucket_id = 'product-images');
create policy "product_images_admin_write" on storage.objects
  for insert with check (bucket_id = 'product-images' and is_admin());
create policy "product_images_admin_update" on storage.objects
  for update using (bucket_id = 'product-images' and is_admin());
create policy "product_images_admin_delete" on storage.objects
  for delete using (bucket_id = 'product-images' and is_admin());