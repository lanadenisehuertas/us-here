-- Run once after questions.sql. More than one photo a day.
-- The newest photo is the photo of the day, exactly as before. The ones it follows are kept here instead of being dropped.
begin;

create table public.day_shots (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  user_id uuid not null references auth.users(id),
  photo_path text not null unique,
  note text not null default '' check (char_length(note) <= 300),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  taken_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid,
  constraint shot_place_is_whole check ((latitude is null) = (longitude is null)),
  constraint shot_path_is_theirs check (
    photo_path = user_id::text || '/daily/' || day::text || '/' || split_part(photo_path, '/', 4)
    and split_part(photo_path, '/', 4) ~ '^[0-9a-f-]{36}[.]jpg$'
  )
);
create index day_shots_of_a_day on public.day_shots (day, user_id);
alter table public.day_shots enable row level security;
revoke all on public.day_shots from public, anon, authenticated;
grant select on public.day_shots to authenticated;
create policy "Members see every photo of a day" on public.day_shots
for select to authenticated using ((select public.is_gallery_member()));
alter publication supabase_realtime add table public.day_shots;

-- Same contract as before, so an older app still works. A second photo no longer takes the place of the first: the first moves into day_shots
-- with its note and place. A day that is already kept gets the new photo too. Sending the same photo again changes nothing.
create or replace function public.set_daily_photo(p_day date, p_path text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
  main public.daily_photos%rowtype;
  album uuid;
begin
  if not public.is_gallery_member() or p_day not between today-1 and today
    or split_part(p_path,'/',1) <> member_id::text
    or not exists(select 1 from storage.objects where bucket_id='date-photos' and name=p_path)
  then raise exception 'Invalid daily upload'; end if;
  -- The same lock as keeping the day, so a photo can't slip between the two.
  perform pg_advisory_xact_lock(7236, p_day - date '2000-01-01');
  if exists (select 1 from public.day_shots s where s.photo_path = p_path) then return null; end if;
  select * into main from public.daily_photos d where d.day = p_day and d.user_id = member_id for update;
  if main.photo_path is null then
    insert into public.daily_photos (day, user_id, photo_path) values (p_day, member_id, p_path);
  elsif main.photo_path = p_path then
    update public.daily_photos set removed_at = null, removed_by = null where day = p_day and user_id = member_id and removed_at is not null;
  else
    if (select count(*) from public.day_shots s where s.day = p_day and s.user_id = member_id and s.removed_at is null) >= 11
      then raise exception 'Enough photos for one day'; end if;
    insert into public.day_shots (day, user_id, photo_path, note, latitude, longitude, taken_at, removed_at, removed_by)
    values (p_day, member_id, main.photo_path, main.note, main.latitude, main.longitude, main.updated_at, main.removed_at, main.removed_by);
    update public.daily_photos set photo_path = p_path, updated_at = now(), removed_at = null, removed_by = null, note = '', latitude = null, longitude = null
    where day = p_day and user_id = member_id;
  end if;
  select m.id into album from public.memories m where m.pair_day = p_day;
  if album is not null then
    insert into public.photos (memory_id, uploaded_by, original_path, preview_path, filename, rendition)
    values (album, member_id, p_path, p_path, p_day::text || '-' || left(member_id::text, 8) || '-' || left(split_part(p_path, '/', 4), 4) || '.jpg', 'daily')
    on conflict (original_path) do nothing;
  end if;
  return null;
end;
$$;

-- The day's photo and an earlier one change places, each with everything that belongs to it.
create function public.swap_shot(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  shot public.day_shots%rowtype;
  main public.daily_photos%rowtype;
begin
  select * into strict shot from public.day_shots s where s.id = p_id for update;
  select * into strict main from public.daily_photos d where d.day = shot.day and d.user_id = shot.user_id for update;
  delete from public.day_shots where id = shot.id;
  insert into public.day_shots (id, day, user_id, photo_path, note, latitude, longitude, taken_at, removed_at, removed_by)
  values (shot.id, main.day, main.user_id, main.photo_path, main.note, main.latitude, main.longitude, main.updated_at, main.removed_at, main.removed_by);
  update public.daily_photos set photo_path = shot.photo_path, note = shot.note, latitude = shot.latitude, longitude = shot.longitude,
    updated_at = shot.taken_at, removed_at = shot.removed_at, removed_by = shot.removed_by
  where day = shot.day and user_id = shot.user_id;
end;
$$;

-- Same contract as before. When the day's photo is taken away and there are others, the newest of them steps up.
create or replace function public.set_daily_removed(p_day date, p_removed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  next_one uuid;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.daily_photos
  set removed_at = case when p_removed then now() end,
      removed_by = case when p_removed then auth.uid() end
  where day = p_day and user_id = auth.uid();
  if not found then raise exception 'Not yours to change'; end if;
  if p_removed then
    select s.id into next_one from public.day_shots s
    where s.day = p_day and s.user_id = auth.uid() and s.removed_at is null order by s.taken_at desc, s.id limit 1;
    if next_one is not null then perform public.swap_shot(next_one); end if;
  end if;
end;
$$;

-- The three things a person can do with one photo of a day, whether it is the day's photo or an earlier one. It is named by its file.
create function public.set_shot_removed(p_path text, p_removed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  shot public.day_shots%rowtype;
  main_day date;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  select d.day into main_day from public.daily_photos d where d.photo_path = p_path and d.user_id = auth.uid();
  if main_day is not null then
    perform public.set_daily_removed(main_day, p_removed);
    return;
  end if;
  update public.day_shots
  set removed_at = case when p_removed then now() end,
      removed_by = case when p_removed then auth.uid() end
  where photo_path = p_path and user_id = auth.uid()
  returning * into shot;
  if not found then raise exception 'Not yours to change'; end if;
  -- It came back to a day whose own photo is gone, so it takes that place.
  if not p_removed and exists (select 1 from public.daily_photos d where d.day = shot.day and d.user_id = shot.user_id and d.removed_at is not null)
    then perform public.swap_shot(shot.id); end if;
end;
$$;
create function public.top_shot(p_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  chosen uuid;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if exists (select 1 from public.daily_photos d where d.photo_path = p_path and d.user_id = auth.uid() and d.removed_at is null) then return; end if;
  select s.id into chosen from public.day_shots s where s.photo_path = p_path and s.user_id = auth.uid() and s.removed_at is null;
  if chosen is null then raise exception 'Not yours to change'; end if;
  perform public.swap_shot(chosen);
end;
$$;
-- Only the person who sent a photo writes on it or says where it was taken. Its copy in a kept day always says the same.
create function public.note_shot(p_path text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  words text := btrim(coalesce(p_note, ''));
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.daily_photos set note = words where photo_path = p_path and user_id = auth.uid() and removed_at is null;
  if not found then
    update public.day_shots set note = words where photo_path = p_path and user_id = auth.uid() and removed_at is null;
    if not found then raise exception 'Not yours to change'; end if;
  end if;
  update public.photos set note = words where original_path = p_path and uploaded_by = auth.uid();
end;
$$;
create function public.place_shot(p_path text, p_latitude double precision, p_longitude double precision)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.daily_photos set latitude = p_latitude, longitude = p_longitude where photo_path = p_path and user_id = auth.uid();
  if not found then
    update public.day_shots set latitude = p_latitude, longitude = p_longitude where photo_path = p_path and user_id = auth.uid();
    if not found then raise exception 'Not yours to change'; end if;
  end if;
  update public.photos set latitude = p_latitude, longitude = p_longitude where original_path = p_path and uploaded_by = auth.uid();
end;
$$;

-- Same contracts as before, and they reach the earlier photos of a day too.
create or replace function public.place_day(p_day date, p_latitude double precision, p_longitude double precision, p_mine boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.daily_photos set latitude = p_latitude, longitude = p_longitude
  where day = p_day and removed_at is null and (not p_mine or user_id = auth.uid());
  if not found then raise exception 'Day not found'; end if;
  update public.day_shots set latitude = p_latitude, longitude = p_longitude
  where day = p_day and removed_at is null and (not p_mine or user_id = auth.uid());
end;
$$;
create or replace function public.note_photo(p_id uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  changed public.photos%rowtype;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.photos set note = btrim(coalesce(p_note, '')) where id = p_id and uploaded_by = auth.uid() and removed_at is null
  returning * into changed;
  if not found then raise exception 'Not yours to change'; end if;
  if changed.rendition = 'daily' then
    update public.daily_photos set note = changed.note where photo_path = changed.original_path and user_id = auth.uid();
    update public.day_shots set note = changed.note where photo_path = changed.original_path and user_id = auth.uid();
  end if;
end;
$$;

-- Same contract as before. Keeping a day now keeps every photo of it, each with the time it was sent.
create or replace function public.save_pair(p_day date, p_song uuid default null, p_note text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  album uuid;
  song public.music_shares%rowtype;
  words text := left(btrim(coalesce(p_note, '')), 1200);
  n integer;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  perform pg_advisory_xact_lock(7236, p_day - date '2000-01-01');
  select id into album from public.memories where pair_day=p_day;
  if found then
    update public.memories set removed_at=null, removed_by=null
    where id=album and removed_at is not null;
    update public.memories set note = case when note = '' then words else note || E'\n\n' || words end
    where id=album and words <> '' and position(words in note) = 0 and char_length(note) + char_length(words) <= 5290;
    return album;
  end if;
  if p_song is not null then
    select * into strict song from public.music_shares
    where id=p_song and removed_at is null and (created_at at time zone 'Asia/Manila')::date=p_day;
  end if;
  insert into public.memories (created_by,title,date,pair_day,song_link,song_label,note)
  values (auth.uid(),to_char(p_day,'Mon FMDD, YYYY'),p_day,p_day,song.link,song.label,words)
  returning id into album;
  insert into public.photos(memory_id,uploaded_by,original_path,preview_path,filename,rendition,latitude,longitude,note,created_at)
    select album,d.user_id,d.photo_path,d.photo_path,p_day::text||'-'||left(d.user_id::text,8)||'.jpg','daily',d.latitude,d.longitude,d.note,d.updated_at
    from public.daily_photos d
    join public.gallery_members m on m.user_id=d.user_id
    join storage.objects o on o.bucket_id='date-photos' and o.name=d.photo_path
    where d.day=p_day and d.removed_at is null;
  get diagnostics n = row_count;
  if n <> 2 or not exists (select 1 from public.photos where memory_id=album and uploaded_by=auth.uid())
    then raise exception 'Both photos required'; end if;
  insert into public.photos(memory_id,uploaded_by,original_path,preview_path,filename,rendition,latitude,longitude,note,created_at)
    select album,s.user_id,s.photo_path,s.photo_path,p_day::text||'-'||left(s.user_id::text,8)||'-'||left(split_part(s.photo_path,'/',4),4)||'.jpg','daily',s.latitude,s.longitude,s.note,s.taken_at
    from public.day_shots s
    join public.gallery_members m on m.user_id=s.user_id
    join storage.objects o on o.bucket_id='date-photos' and o.name=s.photo_path
    where s.day=p_day and s.removed_at is null
    on conflict (original_path) do nothing;
  return album;
end;
$$;

revoke all on function public.swap_shot(uuid), public.set_shot_removed(text, boolean), public.top_shot(text), public.note_shot(text, text),
  public.place_shot(text, double precision, double precision) from public, anon, authenticated;
grant execute on function public.set_shot_removed(text, boolean), public.top_shot(text), public.note_shot(text, text),
  public.place_shot(text, double precision, double precision) to authenticated;
commit;
