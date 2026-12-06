-- Optional fabric stretch (percent) used by the storefront size finder.
-- NULL / missing means "unknown" and is treated as 0% (no stretch).
-- Safe to re-run; no existing data is modified.
alter table public.size_guides
  add column if not exists stretch_percent numeric(5,2);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'size_guides_stretch_percent_check'
  ) then
    alter table public.size_guides
      add constraint size_guides_stretch_percent_check
      check (stretch_percent is null or (stretch_percent >= 0 and stretch_percent <= 50));
  end if;
end $$;
