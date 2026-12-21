-- Run once after the three starter migrations. Existing objects and rows stay in place.
begin;
alter table public.memories add column pair_day date unique,
  add column song_link text, add column song_label text;
alter table public.photos add column rendition text not null default 'original'
  check (rendition in ('original','clean','daily'));
revoke insert on public.memories from authenticated;
grant insert (id,created_by,title,date,place,note,latitude,longitude) on public.memories to authenticated;
alter policy "Members add their photo records" on public.photos with check (
  (select public.is_gallery_member()) and uploaded_by = (select auth.uid())
  and split_part(original_path,'/',2) <> 'daily'
  and (preview_path is null or split_part(preview_path,'/',2) <> 'daily')
  and rendition <> 'daily'
);
-- Daily uploads are immutable, unique JPEGs. Only the pointer moves on a retake.
-- Forbid client deletion even by the uploader, including legacy cleanup requests.
alter policy "Members can clean up their uploads" on storage.objects using (
  bucket_id = 'date-photos' and (select public.is_gallery_member())
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (storage.foldername(name))[2] <> 'daily'
  and not exists (select 1 from public.photos p where p.original_path = storage.objects.name
                  or p.preview_path = storage.objects.name)
);
-- Only the RPC can point to a daily upload. Keep its old signature for older clients.
revoke insert, update on public.daily_photos from authenticated;
revoke update (photo_path,updated_at) on public.daily_photos from authenticated;
create or replace function public.set_daily_photo(p_day date,p_path text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if not public.is_gallery_member() or p_day not between today-1 and today
    or split_part(p_path,'/',1) <> member_id::text
    or not exists(select 1 from storage.objects where bucket_id='date-photos' and name=p_path)
  then raise exception 'Invalid daily upload'; end if;
  -- The original table check enforces user/day/path correspondence.
  insert into public.daily_photos (day,user_id,photo_path) values (p_day,member_id,p_path)
    on conflict (day,user_id) do update set photo_path=excluded.photo_path,updated_at=now()
    where public.daily_photos.photo_path <> excluded.photo_path;
  return null;
end;
$$;
revoke all on function public.set_daily_photo(date,text) from public, anon, authenticated;
grant execute on function public.set_daily_photo(date,text) to authenticated;

create function public.save_pair(p_day date, p_song uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  album uuid;
  song public.music_shares%rowtype;
  n integer;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  perform pg_advisory_xact_lock(7236, p_day - date '2000-01-01');
  select id into album from public.memories where pair_day=p_day;
  if found then return album; end if;
  if p_song is not null then
    select * into strict song from public.music_shares
    where id=p_song and (created_at at time zone 'Asia/Manila')::date=p_day;
  end if;
  insert into public.memories (created_by,title,date,pair_day,song_link,song_label)
  values (auth.uid(),to_char(p_day,'Mon FMDD, YYYY'),p_day,p_day,song.link,song.label)
  returning id into album;
  insert into public.photos(memory_id,uploaded_by,original_path,preview_path,filename,rendition)
    select album,d.user_id,d.photo_path,d.photo_path,p_day::text||'-'||left(d.user_id::text,8)||'.jpg','daily'
    from public.daily_photos d
    join public.gallery_members m on m.user_id=d.user_id
    join storage.objects o on o.bucket_id='date-photos' and o.name=d.photo_path
    where d.day=p_day;
  get diagnostics n = row_count;
  if n <> 2 or not exists (select 1 from public.photos where memory_id=album and uploaded_by=auth.uid())
    then raise exception 'Both photos required'; end if;
  return album;
end;
$$;
revoke all on function public.save_pair(date,uuid) from public,anon,authenticated;
grant execute on function public.save_pair(date,uuid) to authenticated;
alter publication supabase_realtime add table public.memories,public.photos;
commit;
