-- Serialize concurrent checkout retries that use the same idempotency key.
-- The original function remains private so all public RPC calls go through
-- the advisory-lock wrapper below.

alter function public.place_order(jsonb)
  rename to place_order_without_idempotency_lock;

revoke all on function public.place_order_without_idempotency_lock(jsonb)
  from public, anon, authenticated, service_role;

create function public.place_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idempotency_key text := nullif(btrim(payload->>'idempotency_key'), '');
begin
  if v_idempotency_key is not null then
    perform pg_advisory_xact_lock(
      hashtextextended('place_order:' || v_idempotency_key, 0)
    );
  end if;

  return public.place_order_without_idempotency_lock(payload);
end;
$$;

revoke all on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated, service_role;

comment on function public.place_order(jsonb) is
  'Atomically places orders and serializes retries by idempotency key.';
