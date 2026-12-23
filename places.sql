-- Run once after notices-2.sql. Lets a photo have a place of its own, so the map can show photos and not only dates.
-- Nothing is guessed: a place comes from the photo file, from the phone if that switch is on, or from a finger on the map.
begin;

alter table public.photos
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180),
  add constraint photo_place_is_whole check ((latitude is null) = (longitude is null));
alter table public.daily_photos
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180),
  add constraint daily_place_is_whole check ((latitude is null) = (longitude is null));
create index daily_photos_placed on public.daily_photos (day) where latitude is not null;

-- One photo in an album. The map belongs to both, so either person can place or move it. Two nulls take it off.
create function public.place_photo(p_id uuid, p_latitude double precision, p_longitude double precision)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.photos set latitude = p_latitude, longitude = p_longitude where id = p_id and removed_at is null;
  if not found then raise exception 'Photo not found'; end if;
end;
$$;

-- A day of daily photos. By default both photos of that day, or only your own, which is what the camera uses.
create function public.place_day(p_day date, p_latitude double precision, p_longitude double precision, p_mine boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.daily_photos set latitude = p_latitude, longitude = p_longitude
  where day = p_day and removed_at is null and (not p_mine or user_id = auth.uid());
  if not found then raise exception 'Day not found'; end if;
end;
$$;

-- Same contract as before. A different photo starts without the old photo's place.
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
      set photo_path=excluded.photo_path, updated_at=now(), removed_at=null, removed_by=null,
        latitude=case when public.daily_photos.photo_path = excluded.photo_path then public.daily_photos.latitude end,
        longitude=case when public.daily_photos.photo_path = excluded.photo_path then public.daily_photos.longitude end
    where public.daily_photos.photo_path <> excluded.photo_path
      or public.daily_photos.removed_at is not null;
  return null;
end;
$$;

-- Same contract as before. A kept day takes the places of its two photos along.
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
  insert into public.photos(memory_id,uploaded_by,original_path,preview_path,filename,rendition,latitude,longitude)
    select album,d.user_id,d.photo_path,d.photo_path,p_day::text||'-'||left(d.user_id::text,8)||'.jpg','daily',d.latitude,d.longitude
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

revoke all on function public.place_photo(uuid, double precision, double precision), public.place_day(date, double precision, double precision, boolean) from public, anon, authenticated;
grant execute on function public.place_photo(uuid, double precision, double precision), public.place_day(date, double precision, double precision, boolean) to authenticated;
commit;
