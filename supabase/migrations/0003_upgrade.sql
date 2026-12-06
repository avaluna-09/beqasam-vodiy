-- ============================================================
-- CLOTHES — Full-stack upgrade, migration 0003
-- Run AFTER 0001_init.sql and 0002_chat.sql.
--
-- Adds: staff roles, size guides, outfits, customer lists,
-- inventory journal/reservations, order status history, payments.
-- All new tables are private by default; browsers never query them
-- directly. Server routes use the service role after authorization.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- payment statuses on orders ----------
alter table orders drop constraint if exists orders_payment_status_check;
alter table orders add constraint orders_payment_status_check
  check (payment_status in (
    'pending', 'awaiting_confirmation', 'processing', 'paid',
    'failed', 'cancelled', 'refunded', 'partially_refunded'
  ));

-- ---------- staff roles ----------
update admin_roles set role = 'owner' where role = 'admin';

do $$
begin
  alter table admin_roles
    add constraint admin_roles_role_check
    check (role in ('owner', 'manager', 'seller', 'admin'));
exception when duplicate_object then null;
end $$;

create table if not exists staff_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function current_staff_id()
returns uuid language sql stable security definer set search_path = public
as $$ select auth.uid() $$;

create or replace function current_actor_name()
returns text language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select display_name from staff_profiles where user_id = auth.uid() and is_active),
    case when auth.uid() is null then 'system' else 'staff' end
  )
$$;

create or replace function has_staff_role(p_roles text[])
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from admin_roles
    where user_id = auth.uid()
      and (role = any(p_roles) or role = 'admin')
  )
$$;

create or replace function is_owner()
returns boolean language sql stable security definer set search_path = public
as $$ select has_staff_role(array['owner']) $$;

create or replace function is_manager()
returns boolean language sql stable security definer set search_path = public
as $$ select has_staff_role(array['owner', 'manager']) $$;

-- Service-role calls are trusted because the server has already authorized
-- the request; SQL functions called through the service role must use this
-- check instead of is_admin(), which depends on auth.uid() being present.
create or replace function is_privileged()
returns boolean language sql stable security definer set search_path = public
as $$ select is_admin() or auth.role() = 'service_role' $$;

-- ---------- size guides ----------
create table if not exists size_guides (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products (id) on delete cascade,
  category_id uuid references categories (id) on delete cascade,
  name_ru text not null,
  name_uz text not null,
  garment_type text not null default '',
  fit_notes_ru text not null default '',
  fit_notes_uz text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint size_guide_owner_check check (product_id is not null or category_id is not null)
);
create index if not exists size_guides_product_idx on size_guides (product_id);
create index if not exists size_guides_category_idx on size_guides (category_id);

create table if not exists size_guide_measurements (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references size_guides (id) on delete cascade,
  size_label text not null,
  garment_chest_cm numeric(6,2),
  garment_waist_cm numeric(6,2),
  garment_hips_cm numeric(6,2),
  garment_length_cm numeric(6,2),
  height_min_cm numeric(6,2),
  height_max_cm numeric(6,2),
  sort_order int not null default 0,
  unique (guide_id, size_label)
);
create index if not exists size_measurements_guide_idx on size_guide_measurements (guide_id, sort_order);

-- ---------- outfits / complete the look ----------
create table if not exists outfits (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_ru text not null,
  title_uz text not null,
  description_ru text not null default '',
  description_uz text not null default '',
  gender text check (gender in ('women', 'men')),
  season text not null default '',
  style text not null default '',
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists outfit_items (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references outfits (id) on delete cascade,
  product_id uuid not null references products (id) on delete cascade,
  sort_order int not null default 0,
  is_required boolean not null default true,
  unique (outfit_id, product_id)
);
create index if not exists outfit_items_outfit_idx on outfit_items (outfit_id, sort_order);

-- ---------- customer lists (server-side for authenticated customers) ----------
create table if not exists customer_favorites (
  id uuid primary key default gen_random_uuid(),
  customer_key text not null,
  product_id uuid not null references products (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (customer_key, product_id)
);
create index if not exists customer_favorites_key_idx on customer_favorites (customer_key, created_at desc);

create table if not exists recently_viewed (
  id uuid primary key default gen_random_uuid(),
  customer_key text not null,
  product_id uuid not null references products (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  unique (customer_key, product_id)
);
create index if not exists recently_viewed_key_idx on recently_viewed (customer_key, viewed_at desc);

-- ---------- inventory journal ----------
create table if not exists inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants (id) on delete cascade,
  delta int not null,
  reason text not null,
  order_id uuid references orders (id) on delete set null,
  actor_id uuid,
  actor_name text not null default 'system',
  created_at timestamptz not null default now()
);
create index if not exists inventory_movements_variant_idx on inventory_movements (variant_id, created_at desc);
create index if not exists inventory_movements_order_idx on inventory_movements (order_id);

create table if not exists inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  variant_id uuid not null references product_variants (id) on delete cascade,
  quantity int not null check (quantity > 0),
  status text not null default 'active'
    check (status in ('active', 'released', 'fulfilled', 'expired')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  unique (order_id, variant_id)
);
create index if not exists inventory_reservations_status_idx on inventory_reservations (status, expires_at);
create index if not exists inventory_reservations_order_idx on inventory_reservations (order_id);

-- Orders created before 0003 already decremented stock but have no reservation
-- row. Backfill them with non-expiring holds: this records existing held stock
-- instead of inventing new inventory or blocking status transitions.
insert into inventory_reservations (order_id, variant_id, quantity, status, expires_at)
select o.id, oi.variant_id, sum(oi.quantity)::int, 'active', null
  from orders o
  join order_items oi on oi.order_id = o.id
 where o.order_status <> 'cancelled'
   and not exists (select 1 from inventory_reservations r where r.order_id = o.id)
 group by o.id, oi.variant_id;

-- ---------- order history + secure tracking token ----------
alter table orders add column if not exists access_token uuid not null default gen_random_uuid();
create unique index if not exists orders_access_token_idx on orders (access_token);

create table if not exists order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  actor_id uuid,
  actor_name text not null default 'system',
  created_at timestamptz not null default now()
);
create index if not exists order_status_history_order_idx on order_status_history (order_id, created_at);

-- ---------- payments ----------
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  provider text not null check (provider in ('on_confirmation', 'click', 'payme')),
  amount_uzs bigint not null check (amount_uzs >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded')),
  external_id text,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (order_id, provider)
);
create index if not exists payments_order_idx on payments (order_id);
create index if not exists payments_status_idx on payments (status, created_at desc);

create table if not exists payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references payments (id) on delete cascade,
  external_event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  signature_valid boolean not null default false,
  created_at timestamptz not null default now(),
  unique (payment_id, external_event_id)
);
create index if not exists payment_events_payment_idx on payment_events (payment_id, created_at);

-- ---------- triggers ----------
create or replace function log_inventory_movement()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_delta int := new.stock_quantity - old.stock_quantity;
  v_reason text := nullif(current_setting('app.inventory_reason', true), '');
  v_order text := nullif(current_setting('app.inventory_order_id', true), '');
begin
  if v_delta = 0 then
    return new;
  end if;
  insert into inventory_movements (variant_id, delta, reason, order_id, actor_id, actor_name)
  values (
    new.id,
    v_delta,
    coalesce(v_reason, 'manual_adjustment'),
    case when v_order is null then null else v_order::uuid end,
    auth.uid(),
    current_actor_name()
  );
  return new;
end;
$$;

drop trigger if exists variants_log_movement on product_variants;
create trigger variants_log_movement
  after update of stock_quantity on product_variants
  for each row execute function log_inventory_movement();

create or replace function set_order_inventory_context()
returns trigger language plpgsql as $$
begin
  perform set_config('app.inventory_reason', 'order_reserved', true);
  perform set_config('app.inventory_order_id', new.order_id::text, true);
  return new;
end;
$$;

drop trigger if exists order_items_set_context on order_items;
create trigger order_items_set_context
  before insert on order_items
  for each row execute function set_order_inventory_context();

create or replace function set_cancel_inventory_context()
returns trigger language plpgsql as $$
begin
  if new.order_status = 'cancelled' and old.order_status <> 'cancelled' then
    perform set_config('app.inventory_reason', 'order_cancelled', true);
    perform set_config('app.inventory_order_id', new.id::text, true);
  end if;
  return new;
end;
$$;

drop trigger if exists orders_set_cancel_context on orders;
create trigger orders_set_cancel_context
  before update of order_status on orders
  for each row execute function set_cancel_inventory_context();

create or replace function create_order_reservations()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_ttl int := 30;
  v_settings jsonb;
begin
  select data into v_settings from store_settings where id = 1;
  if v_settings ? 'reservation_ttl_minutes' then
    v_ttl := greatest(1, (v_settings->>'reservation_ttl_minutes')::int);
  end if;

  insert into inventory_reservations (order_id, variant_id, quantity, status, expires_at)
  values (new.order_id, new.variant_id, new.quantity, 'active', now() + (v_ttl || ' minutes')::interval)
  on conflict (order_id, variant_id) do update
    set quantity = inventory_reservations.quantity + excluded.quantity,
        status = 'active',
        expires_at = excluded.expires_at,
        released_at = null;
  return new;
end;
$$;

drop trigger if exists order_items_create_reservation on order_items;
create trigger order_items_create_reservation
  after insert on order_items
  for each row execute function create_order_reservations();

create or replace function sync_reservations_with_order()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.order_status = 'cancelled' and old.order_status <> 'cancelled' then
    update inventory_reservations
       set status = 'released', released_at = now()
     where order_id = new.id and status = 'active';
  elsif new.order_status = 'delivered' and old.order_status <> 'delivered' then
    update inventory_reservations
       set status = 'fulfilled', released_at = now()
     where order_id = new.id and status = 'active';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_sync_reservations on orders;
create trigger orders_sync_reservations
  after update of order_status on orders
  for each row execute function sync_reservations_with_order();

-- Every cancellation path (RPC, direct admin update, expiry job) returns stock
-- through this idempotent trigger. The journal is the source of truth: an order
-- with no negative 'order_reserved' movement is legacy data and must not invent
-- stock. Direct deletes are forbidden because they would orphan accounting.
create or replace function restore_cancelled_order_stock()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  r record;
  v_restored int;
begin
  if new.order_status is distinct from 'cancelled' or old.order_status = 'cancelled' then
    return new;
  end if;
  if not exists (
    select 1 from inventory_movements
     where order_id = new.id and reason = 'order_reserved' and delta < 0
  ) then
    return new;
  end if;

  for r in
    select variant_id, (-sum(delta))::int as qty
      from inventory_movements
     where order_id = new.id and reason = 'order_reserved' and delta < 0
     group by variant_id
     order by variant_id
  loop
    select coalesce(sum(delta), 0)::int into v_restored
      from inventory_movements
     where order_id = new.id and reason = 'order_cancelled' and variant_id = r.variant_id;

    if v_restored < r.qty then
      perform set_config('app.inventory_reason', 'order_cancelled', true);
      perform set_config('app.inventory_order_id', new.id::text, true);
      update product_variants
         set stock_quantity = stock_quantity + (r.qty - v_restored)
       where id = r.variant_id;
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists orders_restore_stock on orders;
create trigger orders_restore_stock
  after update of order_status on orders
  for each row execute function restore_cancelled_order_stock();

create or replace function prevent_order_delete()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  raise exception 'ORDER_DELETE_FORBIDDEN' using errcode = 'P0001';
end;
$$;

drop trigger if exists orders_prevent_delete on orders;
create trigger orders_prevent_delete
  before delete on orders
  for each row execute function prevent_order_delete();

create or replace function log_order_status_history()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.order_status is distinct from old.order_status then
    insert into order_status_history (order_id, from_status, to_status, note, actor_id, actor_name)
    values (new.id, old.order_status, new.order_status, null, auth.uid(), current_actor_name());
  end if;
  if new.payment_status is distinct from old.payment_status then
    insert into order_status_history (order_id, from_status, to_status, note, actor_id, actor_name)
    values (new.id, old.payment_status, new.payment_status, 'payment_status', auth.uid(), current_actor_name());
  end if;
  return new;
end;
$$;

drop trigger if exists orders_log_status_history on orders;
create trigger orders_log_status_history
  after update of order_status, payment_status on orders
  for each row execute function log_order_status_history();

-- An order may only progress while its stock is still reserved.
-- Expired reservations are cancelled below; reacting an order rebuilds them.
create or replace function enforce_active_reservation()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.order_status in ('confirmed', 'packed', 'shipped', 'delivered')
     and old.order_status is distinct from new.order_status then
    if not exists (
      select 1
        from inventory_reservations r
       where r.order_id = new.id
         and r.status = 'active'
         and (r.expires_at is null or r.expires_at > now())
       group by r.order_id
      having sum(r.quantity) >= coalesce((
        select sum(quantity) from order_items where order_id = new.id
      ), 0)
    ) then
      raise exception 'RESERVATION_EXPIRED' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_enforce_reservation on orders;
create trigger orders_enforce_reservation
  before update of order_status on orders
  for each row execute function enforce_active_reservation();

-- Expire reservations without touching stock directly. Open orders are
-- cancelled and the cancellation trigger returns stock exactly once for the
-- whole order. Shipped/delivered orders keep their deduction (goods have left).
-- Guard this security-definer function from anonymous callers.
create or replace function release_expired_reservations()
returns int language plpgsql security definer set search_path = public
as $$
declare
  r inventory_reservations%rowtype;
  v_order orders%rowtype;
  v_count int := 0;
begin
  if not is_privileged() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  for r in
    select * from inventory_reservations
     where status = 'active' and expires_at is not null and expires_at < now()
     for update skip locked
  loop
    select * into v_order from orders where id = r.order_id;

    if not found then
      update inventory_reservations
         set status = 'released', released_at = now()
       where id = r.id;
    elsif v_order.order_status in ('shipped', 'delivered', 'cancelled') then
      update inventory_reservations
         set status = 'fulfilled', released_at = now()
       where id = r.id;
    else
      update inventory_reservations
         set status = 'expired', released_at = now()
       where id = r.id;
      v_count := v_count + 1;

      update orders
         set order_status = 'cancelled'
       where id = r.order_id and order_status in ('new', 'confirmed', 'packed');
    end if;
  end loop;
  return v_count;
end;
$$;

-- Initial status event for newly created orders.
create or replace function log_order_created()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into order_status_history (order_id, from_status, to_status, note, actor_id, actor_name)
  values (new.id, null, new.order_status, 'order_created', null, 'system');
  return new;
end;
$$;

drop trigger if exists orders_log_created on orders;
create trigger orders_log_created
  after insert on orders
  for each row execute function log_order_created();

-- Manual inventory adjustment with a row lock and journal entry.
create or replace function adjust_inventory(
  p_variant_id uuid,
  p_delta int,
  p_reason text default 'manual_adjustment'
)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not is_privileged() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if p_delta = 0 then
    raise exception 'VALIDATION:delta' using errcode = 'P0001';
  end if;
  perform set_config('app.inventory_reason', coalesce(nullif(p_reason, ''), 'manual_adjustment'), true);
  perform set_config('app.inventory_order_id', '', true);

  update product_variants
     set stock_quantity = stock_quantity + p_delta
   where id = p_variant_id and stock_quantity + p_delta >= 0;
  if not found then
    raise exception 'UNAVAILABLE:stock' using errcode = 'P0001';
  end if;
end;
$$;

-- Cancel via service role after server-side authorization. Stock restoration
-- is owned by the idempotent AFTER trigger, so direct admin updates behave the
-- same way and cannot double-return inventory.
create or replace function cancel_order(p_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order orders%rowtype;
begin
  if not is_privileged() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_order.order_status <> 'cancelled' then
    update orders set order_status = 'cancelled' where id = p_order_id;
  end if;
  select * into v_order from orders where id = p_order_id;
  return order_to_json(v_order);
end;
$$;

-- Reactivate a cancelled order only if every SKU is available again.
-- Stock is re-decremented and reservations are rebuilt under one lock.
create or replace function reactivate_order(p_order_id uuid, p_status text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_order orders%rowtype;
  v_item record;
  v_variant product_variants%rowtype;
  v_ttl int := 30;
  v_settings jsonb;
  v_next text;
begin
  if not is_privileged() then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;
  if p_status not in ('new', 'confirmed', 'packed', 'shipped', 'delivered') then
    raise exception 'VALIDATION:status' using errcode = 'P0001';
  end if;
  v_next := p_status;

  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_order.order_status <> 'cancelled' then
    -- Already active: a normal status update is enough.
    update orders set order_status = v_next where id = p_order_id;
    select * into v_order from orders where id = p_order_id;
    return order_to_json(v_order);
  end if;

  select data into v_settings from store_settings where id = 1;
  if v_settings ? 'reservation_ttl_minutes' then
    v_ttl := greatest(1, (v_settings->>'reservation_ttl_minutes')::int);
  end if;

  for v_item in
    select variant_id, sum(quantity)::int as quantity
      from order_items
     where order_id = p_order_id
     group by variant_id
     order by variant_id
  loop
    select * into v_variant from product_variants
      where id = v_item.variant_id and stock_quantity >= v_item.quantity
      for update;
    if not found then
      raise exception 'UNAVAILABLE:stock' using errcode = 'P0001';
    end if;
  end loop;

  perform set_config('app.inventory_reason', 'order_reactivated', true);
  perform set_config('app.inventory_order_id', p_order_id::text, true);
  for v_item in
    select variant_id, sum(quantity)::int as quantity
      from order_items
     where order_id = p_order_id
     group by variant_id
     order by variant_id
  loop
    update product_variants
       set stock_quantity = stock_quantity - v_item.quantity
     where id = v_item.variant_id;

    insert into inventory_reservations (order_id, variant_id, quantity, status, expires_at, released_at)
    values (p_order_id, v_item.variant_id, v_item.quantity, 'active', now() + (v_ttl || ' minutes')::interval, null)
    on conflict (order_id, variant_id) do update
      set status = excluded.status,
          quantity = excluded.quantity,
          expires_at = excluded.expires_at,
          released_at = null;
  end loop;

  update orders set order_status = v_next where id = p_order_id;
  select * into v_order from orders where id = p_order_id;
  return order_to_json(v_order);
end;
$$;

-- ---------- RLS: private by default ----------
-- All server-side order mutations go through SECURITY DEFINER RPCs or the
-- service role. Direct PostgREST updates/deletes by an authenticated admin
-- are no longer allowed: they would bypass reservation/accounting rules.
drop policy if exists orders_admin_all on orders;
create policy orders_admin_read on orders for select using (is_admin());
drop policy if exists order_items_admin_all on order_items;
create policy order_items_admin_read on order_items for select using (is_admin());

alter table staff_profiles enable row level security;
alter table size_guides enable row level security;
alter table size_guide_measurements enable row level security;
alter table outfits enable row level security;
alter table outfit_items enable row level security;
alter table customer_favorites enable row level security;
alter table recently_viewed enable row level security;
alter table inventory_movements enable row level security;
alter table inventory_reservations enable row level security;
alter table order_status_history enable row level security;
alter table payments enable row level security;
alter table payment_events enable row level security;

drop policy if exists staff_profiles_self_read on staff_profiles;
create policy staff_profiles_self_read on staff_profiles
  for select using (user_id = auth.uid());
drop policy if exists staff_profiles_owner_all on staff_profiles;
create policy staff_profiles_owner_all on staff_profiles
  for all using (is_owner()) with check (is_owner());

drop policy if exists size_guides_public_read on size_guides;
create policy size_guides_public_read on size_guides
  for select using (
    is_active and (
      (product_id is not null and exists (
        select 1 from products p where p.id = product_id and p.is_active
      )) or
      (category_id is not null and exists (
        select 1 from categories c where c.id = category_id and c.is_active
      ))
    )
  );
drop policy if exists size_guides_manager_all on size_guides;
create policy size_guides_manager_all on size_guides
  for all using (is_manager()) with check (is_manager());

drop policy if exists size_measurements_public_read on size_guide_measurements;
create policy size_measurements_public_read on size_guide_measurements
  for select using (
    exists (
      select 1 from size_guides g
       where g.id = guide_id
         and g.is_active
         and (
           (g.product_id is not null and exists (
             select 1 from products p where p.id = g.product_id and p.is_active
           )) or
           (g.category_id is not null and exists (
             select 1 from categories c where c.id = g.category_id and c.is_active
           ))
         )
    )
  );
drop policy if exists size_measurements_manager_all on size_guide_measurements;
create policy size_measurements_manager_all on size_guide_measurements
  for all using (is_manager()) with check (is_manager());

drop policy if exists outfits_public_read on outfits;
create policy outfits_public_read on outfits
  for select using (is_active);
drop policy if exists outfits_manager_all on outfits;
create policy outfits_manager_all on outfits
  for all using (is_manager()) with check (is_manager());

drop policy if exists outfit_items_public_read on outfit_items;
create policy outfit_items_public_read on outfit_items
  for select using (exists (select 1 from outfits o where o.id = outfit_id and o.is_active));
drop policy if exists outfit_items_manager_all on outfit_items;
create policy outfit_items_manager_all on outfit_items
  for all using (is_manager()) with check (is_manager());

-- Authenticated customers may manage only their own key. Guest lists remain
-- localStorage-only; the service role is used for any server-side guest sync.
drop policy if exists favorites_self_all on customer_favorites;
create policy favorites_self_all on customer_favorites
  for all using (customer_key = auth.uid()::text) with check (customer_key = auth.uid()::text);
drop policy if exists recent_self_all on recently_viewed;
create policy recent_self_all on recently_viewed
  for all using (customer_key = auth.uid()::text) with check (customer_key = auth.uid()::text);

drop policy if exists inventory_movements_manager_read on inventory_movements;
create policy inventory_movements_manager_read on inventory_movements
  for select using (is_manager());
drop policy if exists inventory_reservations_manager_read on inventory_reservations;
create policy inventory_reservations_manager_read on inventory_reservations
  for select using (is_manager());
drop policy if exists order_history_manager_read on order_status_history;
create policy order_history_manager_read on order_status_history
  for select using (is_manager());

drop policy if exists payments_manager_read on payments;
create policy payments_manager_read on payments
  for select using (is_manager());
drop policy if exists payment_events_manager_read on payment_events;
create policy payment_events_manager_read on payment_events
  for select using (is_manager());

-- Product photo writes must follow the staff role matrix. Service-role
-- uploads from server actions bypass RLS, but direct anon writes cannot.
drop policy if exists "product_images_admin_write" on storage.objects;
create policy "product_images_manager_write" on storage.objects
  for insert with check (bucket_id = 'product-images' and is_manager());
drop policy if exists "product_images_admin_update" on storage.objects;
create policy "product_images_manager_update" on storage.objects
  for update using (bucket_id = 'product-images' and is_manager());
drop policy if exists "product_images_admin_delete" on storage.objects;
create policy "product_images_manager_delete" on storage.objects
  for delete using (bucket_id = 'product-images' and is_manager());

-- Defense in depth: every privileged RPC already checks is_privileged(), but
-- Postgres grants EXECUTE to PUBLIC by default. Remove anon/authenticated
-- access so a browser can never call these functions directly.
revoke execute on function release_expired_reservations() from public, anon, authenticated;
grant execute on function release_expired_reservations() to service_role;
revoke execute on function adjust_inventory(uuid, int, text) from public, anon, authenticated;
grant execute on function adjust_inventory(uuid, int, text) to service_role;
revoke execute on function cancel_order(uuid) from public, anon, authenticated;
grant execute on function cancel_order(uuid) to service_role;
revoke execute on function reactivate_order(uuid, text) from public, anon, authenticated;
grant execute on function reactivate_order(uuid, text) to service_role;

-- Settings gains demo-friendly operational values without a schema change.
update store_settings
   set data = data || jsonb_build_object(
     'reservation_ttl_minutes', 30,
     'low_stock_threshold', 3
   )
 where id = 1;
