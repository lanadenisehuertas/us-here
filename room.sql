-- Run once after questions.sql. Lets several photo stores stand in a row, so their free room adds up, and lets older originals move there.
-- Nothing changes until the photo-store function is deployed: see "More room for photos" in README.md.
begin;

-- Which store holds the file. A store keeps its number for good, or its photos can't be found again.
alter table public.stored_files add column store smallint not null default 1 check (store between 1 and 5);

create function public.stored_in(p_store integer)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(f.bytes), 0)::bigint from public.stored_files f
  where f.store = p_store and (f.stored_at is not null or f.asked_at > now() - interval '1 hour');
$$;

-- For the function only. The number of the first store with room, 'have' when the file is already there, or why not.
create function public.claim_place(p_from uuid, p_path text, p_bytes bigint, p_limits bigint[])
returns text language plpgsql security definer set search_path = '' as $$
declare
  known public.stored_files%rowtype;
  place integer;
begin
  if not exists(select 1 from public.gallery_members m where m.user_id = p_from) then return 'member'; end if;
  if split_part(p_path, '/', 1) <> p_from::text then return 'path'; end if;
  perform pg_advisory_xact_lock(hashtextextended('stored_files', 0));
  select * into known from public.stored_files f where f.path = p_path;
  if known.stored_at is not null then return 'have'; end if;
  -- A second try of the same file doesn't count twice.
  delete from public.stored_files f where f.path = p_path;
  for place in 1 .. coalesce(array_length(p_limits, 1), 0) loop
    if public.stored_in(place) + p_bytes <= p_limits[place] then
      insert into public.stored_files (path, user_id, bytes, store) values (p_path, p_from, p_bytes, place);
      return place::text;
    end if;
  end loop;
  return 'full';
end;
$$;
create function public.place_of_upload(p_from uuid, p_path text)
returns integer language sql stable security definer set search_path = '' as $$
  select f.store::integer from public.stored_files f where f.path = p_path and f.user_id = p_from;
$$;
create function public.place_of_file(p_from uuid, p_path text)
returns integer language sql stable security definer set search_path = '' as $$
  select f.store::integer from public.stored_files f
  where f.path = p_path and f.stored_at is not null and exists(select 1 from public.gallery_members m where m.user_id = p_from);
$$;

-- An original that is safely in another store. Only its owner moves it, only to their own copy that has arrived, and never a daily photo.
-- Answers with the old address, which nothing points to any more, so the app can clear it away.
create function public.move_original(p_id uuid, p_path text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  photo public.photos%rowtype;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  select * into photo from public.photos p where p.id = p_id for update;
  if photo.id is null or photo.uploaded_by <> auth.uid() or photo.rendition = 'daily' or split_part(photo.original_path, '/', 2) in ('daily', 'far') then raise exception 'Not yours to move'; end if;
  if p_path <> auth.uid()::text || '/far/' || photo.memory_id::text || '/' || photo.id::text || '-original'
    or not exists(select 1 from public.stored_files f where f.path = p_path and f.stored_at is not null) then raise exception 'Not there yet'; end if;
  -- With no small copy, the gallery still needs the original where it is.
  if photo.preview_path is null then raise exception 'No small copy'; end if;
  update public.photos set original_path = p_path where id = p_id;
  return photo.original_path;
end;
$$;

revoke all on function public.stored_in(integer), public.claim_place(uuid, text, bigint, bigint[]), public.place_of_upload(uuid, text), public.place_of_file(uuid, text), public.move_original(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_place(uuid, text, bigint, bigint[]), public.place_of_upload(uuid, text), public.place_of_file(uuid, text), public.confirm_room(uuid, text, bigint) to service_role;
grant execute on function public.move_original(uuid, text) to authenticated;
commit;
