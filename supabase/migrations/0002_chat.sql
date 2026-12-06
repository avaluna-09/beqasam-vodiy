-- ============================================================
-- CLOTHES — customer/seller chat (migration 0002)
-- Run AFTER 0001_init.sql in the Supabase SQL editor.
--
-- All chat data is private. Browsers NEVER query these tables
-- directly: every access goes through our server routes, which
-- verify the signed httpOnly guest session or the admin session.
-- Realtime is consumed server-side (service role) and streamed to
-- clients over /api/chat/events and /api/admin/chats/events.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- sellers / operators ----------
create table if not exists chat_operators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- conversations ----------
create table if not exists chat_threads (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (length(customer_name) between 2 and 120),
  customer_phone text not null check (customer_phone ~ '^998[0-9]{9}$'),
  locale text not null default 'ru' check (locale in ('ru', 'uz')),
  status text not null default 'open'
    check (status in ('open', 'pending', 'closed')),
  assigned_to uuid references chat_operators (user_id) on delete set null,
  product_snapshot jsonb,
  customer_unread int not null default 0,
  seller_unread int not null default 0,
  identity_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index if not exists chat_threads_status_idx on chat_threads (status, last_message_at desc);
create index if not exists chat_threads_assigned_idx on chat_threads (assigned_to);
create index if not exists chat_threads_phone_idx on chat_threads (customer_phone, last_message_at desc);

-- Signed guest sessions are stored as SHA-256 hashes only.
-- Several sessions (e.g. after OTP recovery) may access one thread.
create table if not exists chat_thread_sessions (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references chat_threads (id) on delete cascade,
  session_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists chat_thread_sessions_thread_idx on chat_thread_sessions (thread_id);

-- ---------- messages ----------
create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references chat_threads (id) on delete cascade,
  sender_type text not null check (sender_type in ('customer', 'seller', 'system')),
  sender_id uuid references chat_operators (user_id) on delete set null,
  sender_name text,
  body text not null check (length(body) between 1 and 4000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_thread_idx on chat_messages (thread_id, created_at);

-- ---------- OTP for recovering a chat on another device ----------
create table if not exists chat_otps (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chat_otps_phone_idx on chat_otps (phone, created_at desc);

-- ---------- triggers / atomic helpers ----------
create or replace function chat_touch_thread()
returns trigger language plpgsql as $$
begin
  update chat_threads
     set updated_at = now(),
         last_message_at = now(),
         seller_unread = case when new.sender_type = 'customer' then seller_unread + 1 else seller_unread end,
         customer_unread = case when new.sender_type = 'seller' then customer_unread + 1 else customer_unread end
   where id = new.thread_id;
  return new;
end;
$$;

drop trigger if exists chat_messages_touch on chat_messages;
create trigger chat_messages_touch
  after insert on chat_messages
  for each row execute function chat_touch_thread();

create or replace function chat_consume_otp(p_phone text, p_code_hash text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  r chat_otps%rowtype;
begin
  -- Only the server's service role may consume an OTP. An anon RPC caller
  -- must not be able to burn attempts or take over a recovered chat session.
  if auth.role() is distinct from 'service_role' then
    raise exception 'FORBIDDEN' using errcode = 'P0001';
  end if;

  select * into r
    from chat_otps
   where phone = p_phone
     and used_at is null
     and expires_at > now()
   order by created_at desc
   limit 1
   for update;

  if not found or r.attempts >= 5 then
    return false;
  end if;

  if r.code_hash <> p_code_hash then
    update chat_otps set attempts = attempts + 1 where id = r.id;
    return false;
  end if;

  update chat_otps set used_at = now() where id = r.id;
  return true;
end;
$$;

revoke execute on function chat_consume_otp(text, text) from public, anon, authenticated;
grant execute on function chat_consume_otp(text, text) to service_role;

-- ---------- RLS: no public access at all ----------
alter table chat_threads enable row level security;
alter table chat_thread_sessions enable row level security;
alter table chat_messages enable row level security;
alter table chat_otps enable row level security;
alter table chat_operators enable row level security;

drop policy if exists chat_threads_admin_all on chat_threads;
create policy chat_threads_admin_all on chat_threads
  for all using (is_admin()) with check (is_admin());

drop policy if exists chat_thread_sessions_admin_all on chat_thread_sessions;
create policy chat_thread_sessions_admin_all on chat_thread_sessions
  for all using (is_admin()) with check (is_admin());

drop policy if exists chat_messages_admin_all on chat_messages;
create policy chat_messages_admin_all on chat_messages
  for all using (is_admin()) with check (is_admin());

drop policy if exists chat_otps_admin_read on chat_otps;
create policy chat_otps_admin_read on chat_otps
  for select using (is_admin());

drop policy if exists chat_operators_admin_all on chat_operators;
create policy chat_operators_admin_all on chat_operators
  for all using (is_admin()) with check (is_admin());

drop policy if exists chat_operators_self_read on chat_operators;
create policy chat_operators_self_read on chat_operators
  for select using (user_id = auth.uid());

-- Realtime updates are streamed by the server, not read by browsers.
do $$
begin
  alter publication supabase_realtime add table chat_messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table chat_threads;
exception when duplicate_object then null;
end $$;

-- ---------- Register an existing admin as a named seller ----------
-- insert into chat_operators (user_id, display_name)
-- select id, 'Менеджер CLOTHES' from auth.users where email = '<ADMIN_EMAIL>'
-- on conflict (user_id) do nothing;
