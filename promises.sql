begin;

create table public.promises (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  made_by text not null check (made_by in ('self', 'partner', 'both')),
  target_date date,
  created_at timestamptz not null default now(),
  kept_at timestamptz
);

create index promises_open_idx on public.promises (created_at desc, id desc)
where kept_at is null;
create index promises_kept_idx on public.promises (kept_at desc, id desc)
where kept_at is not null;

alter table public.promises enable row level security;
revoke all on public.promises from public, anon, authenticated;
grant select, insert (id, created_by, body, made_by, target_date)
  on public.promises to authenticated;
grant update (body, made_by, target_date, kept_at)
  on public.promises to authenticated;

create policy "Our members read promises" on public.promises
for select to authenticated using ((select public.is_gallery_member()));
create policy "Our members record promises" on public.promises
for insert to authenticated with check (
  (select public.is_gallery_member()) and created_by = (select auth.uid())
);
create policy "Our members edit shared promises" on public.promises
for update to authenticated using ((select public.is_gallery_member()))
with check ((select public.is_gallery_member()));

alter publication supabase_realtime add table public.promises;

commit;
