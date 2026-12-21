-- Disposable Supabase project only. Seed two members in Auth and gallery_members,
-- a single unlisted Auth user, both daily JPEGs for today, and at least one promise.
-- Run as postgres via SQL Editor. Every test write rolls back.
begin;
do $$
begin
  if (select count(*) from public.gallery_members) <> 2 then raise exception 'Need two members'; end if;
  if not exists(select 1 from public.promises) then raise exception 'Need a promise'; end if;
  perform set_config('test.a',(select user_id::text from public.gallery_members order by user_id limit 1),true);
  perform set_config('test.b',(select user_id::text from public.gallery_members order by user_id desc limit 1),true);
  perform set_config('test.c',(select id::text from auth.users where id not in
    (select user_id from public.gallery_members) limit 1),true);
  if nullif(current_setting('test.c'),'') is null then raise exception 'Need nonmember'; end if;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.a'),true);
do $$
declare
  d date := (now() at time zone 'Asia/Manila')::date;
  m uuid := public.save_pair(d);
  other_path text;
begin
  perform set_config('test.saved',m::text,true);
  if (select count(*) from public.photos where memory_id=m and rendition='daily') <> 2
    then raise exception 'Incomplete archive'; end if;
  select photo_path into strict other_path from public.daily_photos
    where user_id=current_setting('test.b')::uuid and day=d;
  begin
    perform public.set_daily_photo(d,other_path);
    raise exception 'Accepted partner upload';
  exception when raise_exception then
    if sqlerrm <> 'Invalid daily upload' then raise; end if;
  end;
end;
$$;
select set_config('request.jwt.claim.sub',current_setting('test.b'),true);
do $$
begin
  if public.save_pair((now() at time zone 'Asia/Manila')::date)::text <> current_setting('test.saved')
    then raise exception 'Duplicate pair'; end if;
  if not exists(select 1 from public.promises) then raise exception 'Missing shared promises'; end if;
end;
$$;
select set_config('request.jwt.claim.sub',current_setting('test.c'),true);
do $$
begin
  if public.is_gallery_member() or exists(select from public.photos)
    or exists(select from public.memories) or exists(select from public.promises)
    or exists(select from public.daily_photos) or exists(select from public.music_shares)
    or exists(select from storage.objects where bucket_id='date-photos')
    then raise exception 'Nonmember can read private data'; end if;
  begin
    perform public.save_pair((now() at time zone 'Asia/Manila')::date);
    raise exception 'Nonmember can archive';
  exception when raise_exception then
    if sqlerrm <> 'Invite required' then raise; end if;
  end;
end;
$$;
rollback;
