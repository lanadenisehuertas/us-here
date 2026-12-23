-- Run once after widget-2.sql. Lets originals live in a second photo store, past the free 1 GB. Only the photo-store function talks to that store.
-- Nothing changes until the function is deployed: see "More room for photos" in README.md.
begin;

create table public.stored_files (
  path text primary key check (path ~ '^[0-9a-f-]{36}/far/[0-9a-f-]{36}/[0-9a-f-]{36}-original$'),
  user_id uuid not null references public.gallery_members(user_id),
  bytes bigint not null check (bytes between 1 and 50000000),
  asked_at timestamptz not null default now(),
  -- Set once the store itself says that the file is there.
  stored_at timestamptz
);
alter table public.stored_files enable row level security;
revoke all on public.stored_files from public, anon, authenticated;

-- What the second store holds. An upload that was started counts for an hour, so two at once can't both take the last of the room.
create function public.stored_bytes()
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(f.bytes), 0)::bigint from public.stored_files f where f.stored_at is not null or f.asked_at > now() - interval '1 hour';
$$;
create function public.storage_far()
returns bigint language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return public.stored_bytes();
end;
$$;

-- For the function only. 'ok' to upload, 'have' when it is already there, or why not.
create function public.claim_room(p_from uuid, p_path text, p_bytes bigint, p_limit bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare
  known public.stored_files%rowtype;
begin
  if not exists(select 1 from public.gallery_members m where m.user_id = p_from) then return 'member'; end if;
  if split_part(p_path, '/', 1) <> p_from::text then return 'path'; end if;
  perform pg_advisory_xact_lock(hashtextextended('stored_files', 0));
  select * into known from public.stored_files f where f.path = p_path;
  -- A stored original is never written over.
  if known.stored_at is not null then return 'have'; end if;
  if public.stored_bytes() - (case when known.asked_at > now() - interval '1 hour' then known.bytes else 0 end) + p_bytes > p_limit then return 'full'; end if;
  insert into public.stored_files (path, user_id, bytes) values (p_path, p_from, p_bytes)
  on conflict (path) do update set bytes = excluded.bytes, asked_at = now();
  return 'ok';
end;
$$;
create function public.confirm_room(p_from uuid, p_path text, p_bytes bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.stored_files f set bytes = p_bytes, stored_at = coalesce(f.stored_at, now()) where f.path = p_path and f.user_id = p_from;
  return found;
end;
$$;
create function public.may_open_file(p_from uuid, p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.gallery_members m where m.user_id = p_from) and exists(select 1 from public.stored_files f where f.path = p_path and f.stored_at is not null);
$$;

revoke all on function public.stored_bytes(), public.storage_far(), public.claim_room(uuid, text, bigint, bigint), public.confirm_room(uuid, text, bigint), public.may_open_file(uuid, text) from public, anon, authenticated;
grant execute on function public.storage_far() to authenticated;
grant execute on function public.claim_room(uuid, text, bigint, bigint), public.confirm_room(uuid, text, bigint), public.may_open_file(uuid, text) to service_role;
commit;
