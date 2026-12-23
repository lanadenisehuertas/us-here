-- Run once after storage-2.sql. A few words with a picture, and a note when a day is kept.
begin;

alter table public.photos add column note text not null default '' check (char_length(note) <= 300);
alter table public.daily_photos add column note text not null default '' check (char_length(note) <= 300);

-- Only the person who sent a photo writes on it. A daily photo and its copy in a kept day say the same.
create function public.note_photo(p_id uuid, p_note text)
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
  end if;
end;
$$;
create function public.note_day(p_day date, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  changed public.daily_photos%rowtype;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.daily_photos set note = btrim(coalesce(p_note, '')) where day = p_day and user_id = auth.uid() and removed_at is null
  returning * into changed;
  if not found then raise exception 'Not yours to change'; end if;
  update public.photos set note = changed.note where original_path = changed.photo_path and uploaded_by = auth.uid();
end;
$$;

-- Same contract as before. A different photo starts without the old photo's place and note.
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
        note=case when public.daily_photos.photo_path = excluded.photo_path then public.daily_photos.note else '' end,
        latitude=case when public.daily_photos.photo_path = excluded.photo_path then public.daily_photos.latitude end,
        longitude=case when public.daily_photos.photo_path = excluded.photo_path then public.daily_photos.longitude end
    where public.daily_photos.photo_path <> excluded.photo_path
      or public.daily_photos.removed_at is not null;
  return null;
end;
$$;

-- Same contract as before, plus an optional note. An older app that sends only the day and the song still works.
-- When both keep the day with a note, both notes stay. Sending the same note twice adds it once.
drop function public.save_pair(date, uuid);
create function public.save_pair(p_day date, p_song uuid default null, p_note text default '')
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
  insert into public.photos(memory_id,uploaded_by,original_path,preview_path,filename,rendition,latitude,longitude,note)
    select album,d.user_id,d.photo_path,d.photo_path,p_day::text||'-'||left(d.user_id::text,8)||'.jpg','daily',d.latitude,d.longitude,d.note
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

-- The whole app is for two people. A third row on the invite list is refused instead of quietly opening everything to them.
create function public.only_two()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7238);
  -- Adding someone who is already on the list changes nothing, as before.
  if exists (select 1 from public.gallery_members m where m.user_id = new.user_id) then return new; end if;
  if (select count(*) from public.gallery_members) >= 2 then raise exception 'This gallery already has its two people'; end if;
  return new;
end;
$$;
create trigger only_two before insert on public.gallery_members for each row execute function public.only_two();

revoke all on function public.note_photo(uuid, text), public.note_day(date, text), public.save_pair(date, uuid, text), public.only_two() from public, anon, authenticated;
grant execute on function public.note_photo(uuid, text), public.note_day(date, text), public.save_pair(date, uuid, text) to authenticated;
commit;
