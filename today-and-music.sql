begin;

create table public.daily_photos (
  day date not null,
  user_id uuid not null references auth.users(id),
  photo_path text not null unique,
  updated_at timestamptz not null default now(),
  primary key (day, user_id),
  check (
    photo_path = user_id::text || '/daily/' || day::text || '/' || split_part(photo_path, '/', 4)
    and split_part(photo_path, '/', 4) ~ '^[0-9a-f-]{36}[.]jpg$'
  )
);

create table public.music_shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  link text not null check (
    char_length(link) <= 1024
    and link ~ '^https://(open[.]spotify[.]com|spotify[.]link|music[.]apple[.]com|music[.]youtube[.]com)/'
  ),
  label text not null default '' check (char_length(label) <= 100),
  created_at timestamptz not null default now()
);
create index music_shares_recent_idx on public.music_shares (created_at desc);

alter table public.daily_photos enable row level security;
alter table public.music_shares enable row level security;
revoke all on public.daily_photos, public.music_shares from public, anon, authenticated;
grant select, insert on public.daily_photos, public.music_shares to authenticated;
grant update (photo_path, updated_at) on public.daily_photos to authenticated;

create policy "Members see the photo pairs" on public.daily_photos
for select to authenticated using ((select public.is_gallery_member()));
create policy "Members add their own daily photo" on public.daily_photos
for insert to authenticated with check (
  (select public.is_gallery_member()) and user_id = (select auth.uid())
);
create policy "Members update their own daily photo" on public.daily_photos
for update to authenticated using (
  (select public.is_gallery_member()) and user_id = (select auth.uid())
) with check (
  (select public.is_gallery_member()) and user_id = (select auth.uid())
);
create policy "Members read shared music" on public.music_shares
for select to authenticated using ((select public.is_gallery_member()));
create policy "Members send their own music" on public.music_shares
for insert to authenticated with check (
  (select public.is_gallery_member()) and user_id = (select auth.uid())
);

-- Atomic per-person, per-day replacement. Return the displaced path for cleanup.
create function public.set_daily_photo(p_day date, p_path text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  previous_path text;
begin
  insert into public.daily_photos (day, user_id, photo_path)
  values (p_day, member_id, p_path)
  on conflict (day, user_id) do nothing;

  if found then
    return null;
  end if;

  select photo_path into strict previous_path from public.daily_photos
  where day = p_day and user_id = member_id
  for update;

  if previous_path = p_path then
    return null;
  end if;

  update public.daily_photos
  set photo_path = p_path, updated_at = now()
  where day = p_day and user_id = member_id;

  return previous_path;
end;
$$;
revoke all on function public.set_daily_photo(date, text) from public, anon, authenticated;
grant execute on function public.set_daily_photo(date, text) to authenticated;

alter publication supabase_realtime add table public.daily_photos, public.music_shares;

commit;
