-- Optional per-guide fit preference used by the storefront size finder.
-- Safe to re-run; no existing data is modified.
alter table public.size_guides
  add column if not exists fit_preference text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'size_guides_fit_preference_check'
  ) then
    alter table public.size_guides
      add constraint size_guides_fit_preference_check
      check (fit_preference is null or fit_preference in ('relaxed', 'regular', 'fitted'));
  end if;
end $$;
