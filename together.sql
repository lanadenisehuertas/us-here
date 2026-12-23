-- Run once after save-day.sql. Adds names and colors per person, and reversible removal.
-- Nothing is erased: removed rows stay in place with a timestamp and Storage files are untouched.
begin;

create table public.member_profiles (
  user_id uuid primary key references public.gallery_members(user_id) on delete cascade,
  name text not null default '' check (name = btrim(name) and char_length(name) <= 16),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  hair text not null default 'none' check (hair in ('none','tuft','curl')),
  updated_at timestamptz not null default now()
);
alter table public.member_profiles enable row level security;
revoke all on public.member_profiles from public, anon, authenticated;
grant select on public.member_profiles to authenticated;
create policy "Members read the pair" on public.member_profiles
for select to authenticated using ((select public.is_gallery_member()));

-- One row per member, including a member who has not chosen a name yet.
create function public.pair_profiles()
returns table (user_id uuid, name text, color text, hair text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query
    select m.user_id, p.name, p.color, p.hair
    from public.gallery_members m
    left join public.member_profiles p on p.user_id = m.user_id
    order by m.user_id;
end;
$$;

-- Either person can set up both profiles, so one of them can prepare the gift.
create function public.save_profile(p_user uuid, p_name text, p_color text, p_hair text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member()
    or not exists (select 1 from public.gallery_members m where m.user_id = p_user)
  then raise exception 'Invite required'; end if;
  insert into public.member_profiles (user_id, name, color, hair)
  values (p_user, btrim(p_name), lower(p_color), p_hair)
  on conflict (user_id) do update
    set name = excluded.name, color = excluded.color, hair = excluded.hair, updated_at = now();
end;
$$;

alter table public.memories     add column removed_at timestamptz, add column removed_by uuid;
alter table public.photos       add column removed_at timestamptz, add column removed_by uuid;
alter table public.promises     add column removed_at timestamptz, add column removed_by uuid;
alter table public.music_shares add column removed_at timestamptz, add column removed_by uuid;
alter table public.daily_photos add column removed_at timestamptz, add column removed_by uuid;

-- Dates and promises are shared, so either person can remove or restore them.
-- Photos and songs can only be removed or restored by whoever sent them.
create function public.set_removed(p_kind text, p_id uuid, p_removed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  stamp timestamptz := case when p_removed then now() end;
  actor uuid := case when p_removed then auth.uid() end;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if p_kind = 'date' then
    update public.memories set removed_at = stamp, removed_by = actor where id = p_id;
  elsif p_kind = 'promise' then
    update public.promises set removed_at = stamp, removed_by = actor where id = p_id;
  elsif p_kind = 'photo' then
    update public.photos set removed_at = stamp, removed_by = actor
    where id = p_id and uploaded_by = member_id;
  elsif p_kind = 'song' then
    update public.music_shares set removed_at = stamp, removed_by = actor
    where id = p_id and user_id = member_id;
  else
    raise exception 'Unknown kind';
  end if;
  if not found then raise exception 'Not yours to change'; end if;
end;
$$;

create function public.set_daily_removed(p_day date, p_removed boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.daily_photos
  set removed_at = case when p_removed then now() end,
      removed_by = case when p_removed then auth.uid() end
  where day = p_day and user_id = auth.uid();
  if not found then raise exception 'Not yours to change'; end if;
end;
$$;

-- Same contract as before. Posting again after a removal brings the day back.
create or replace function public.set_daily_photo(p_day date, p_path text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if not public.is_gallery_member() or p_day not between today-1 and today
    or split_part(p_path,'/',1) <> member_id::text
    or not exists(select 1 from storage.objects where bucket_id='date-photos' and name=p_path)
  then raise exception 'Invalid daily upload'; end if;
  insert into public.daily_photos (day,user_id,photo_path) values (p_day,member_id,p_path)
    on conflict (day,user_id) do update
      set photo_path=excluded.photo_path, updated_at=now(), removed_at=null, removed_by=null
    where public.daily_photos.photo_path <> excluded.photo_path
      or public.daily_photos.removed_at is not null;
  return null;
end;
$$;

-- Same contract as before. Ignores removed photos and songs. Saving a removed day restores its album.
create or replace function public.save_pair(p_day date, p_song uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  album uuid;
  song public.music_shares%rowtype;
  n integer;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  perform pg_advisory_xact_lock(7236, p_day - date '2000-01-01');
  select id into album from public.memories where pair_day=p_day;
  if found then
    update public.memories set removed_at=null, removed_by=null
    where id=album and removed_at is not null;
    return album;
  end if;
  if p_song is not null then
    select * into strict song from public.music_shares
    where id=p_song and removed_at is null and (created_at at time zone 'Asia/Manila')::date=p_day;
  end if;
  insert into public.memories (created_by,title,date,pair_day,song_link,song_label)
  values (auth.uid(),to_char(p_day,'Mon FMDD, YYYY'),p_day,p_day,song.link,song.label)
  returning id into album;
  insert into public.photos(memory_id,uploaded_by,original_path,preview_path,filename,rendition)
    select album,d.user_id,d.photo_path,d.photo_path,p_day::text||'-'||left(d.user_id::text,8)||'.jpg','daily'
    from public.daily_photos d
    join public.gallery_members m on m.user_id=d.user_id
    join storage.objects o on o.bucket_id='date-photos' and o.name=d.photo_path
    where d.day=p_day and d.removed_at is null;
  get diagnostics n = row_count;
  if n <> 2 or not exists (select 1 from public.photos where memory_id=album and uploaded_by=auth.uid())
    then raise exception 'Both photos required'; end if;
  return album;
end;
$$;

revoke all on function public.pair_profiles(), public.save_profile(uuid,text,text,text),
  public.set_removed(text,uuid,boolean), public.set_daily_removed(date,boolean),
  public.set_daily_photo(date,text), public.save_pair(date,uuid)
from public, anon, authenticated;
grant execute on function public.pair_profiles(), public.save_profile(uuid,text,text,text),
  public.set_removed(text,uuid,boolean), public.set_daily_removed(date,boolean),
  public.set_daily_photo(date,text), public.save_pair(date,uuid)
to authenticated;

alter publication supabase_realtime add table public.member_profiles;
commit;
