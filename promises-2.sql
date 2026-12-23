-- Run once after together.sql. Two kinds of promise: one you do and mark kept, and one that never ends.
begin;
alter table public.promises
  add column kind text not null default 'keep' check (kind in ('keep', 'forever')),
  -- A forever promise has no deadline and is never finished.
  add constraint forever_has_no_end check (kind = 'keep' or (target_date is null and kept_at is null));
grant insert (kind), update (kind) on public.promises to authenticated;
commit;
