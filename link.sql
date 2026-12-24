-- Run once after widget-3.sql. The two of you link up with a code, so nobody has to copy user IDs by hand.
-- The invite list stays the only thing that lets anyone in. A code adds exactly one person to it, and never a third.
begin;

-- Only a fingerprint of the code is kept. The code itself is shown once, on the phone that made it.
create table public.pair_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null,
  made_by uuid references public.gallery_members(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  wrong integer not null default 0,
  used_at timestamptz
);
create table public.pair_tries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tries integer not null default 0,
  since timestamptz not null default now()
);
alter table public.pair_invites enable row level security;
alter table public.pair_tries enable row level security;
revoke all on public.pair_invites, public.pair_tries from public, anon, authenticated;

-- People read codes aloud and type them on phones: case, spaces and look-alike letters don't matter.
create function public.pair_code_hash(p_code text)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(translate(upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')), 'OIL', '011'), 'UTF8')), 'hex');
$$;

-- Eight characters from 32, so 40 random bits. A new code cancels the one before.
create function public.make_pair_code(p_by uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  -- These bytes of a version 4 uuid are fully random. The two that hold its version are left out.
  random_bytes bytea := uuid_send(gen_random_uuid());
  code text := '';
  place integer;
begin
  perform pg_advisory_xact_lock(7238);
  if (select count(*) from public.gallery_members) >= 2 then raise exception 'Both of you are already in'; end if;
  foreach place in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
    code := code || substr(letters, (get_byte(random_bytes, place) & 31) + 1, 1);
  end loop;
  delete from public.pair_invites where used_at is null;
  insert into public.pair_invites (code_hash, made_by) values (public.pair_code_hash(code), p_by);
  return substr(code, 1, 4) || ' ' || substr(code, 5);
end;
$$;

-- For the first person. Run it in the SQL Editor: select public.new_pair_code();
create function public.new_pair_code()
returns text language sql security definer set search_path = '' as $$ select public.make_pair_code(null); $$;

-- For the person who is already in, from the app.
create function public.invite_partner()
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return public.make_pair_code(auth.uid());
end;
$$;

-- Answers with a word instead of an error, because an error would also undo the count of wrong tries.
create function public.join_pair(p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  invite public.pair_invites;
  mine public.pair_tries;
begin
  if person is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(7238);
  if exists (select 1 from public.gallery_members m where m.user_id = person) then return 'in'; end if;
  if (select count(*) from public.gallery_members) >= 2 then return 'full'; end if;

  insert into public.pair_tries as t (user_id, tries) values (person, 1)
  on conflict (user_id) do update set
    tries = case when t.since < now() - interval '1 hour' then 1 else t.tries + 1 end,
    since = case when t.since < now() - interval '1 hour' then now() else t.since end
  returning * into mine;
  if mine.tries > 6 then return 'slow'; end if;

  select * into invite from public.pair_invites i where i.used_at is null and i.expires_at > now() and i.wrong < 20;
  if invite.id is null then return 'none'; end if;
  if invite.code_hash <> public.pair_code_hash(p_code) then
    update public.pair_invites set wrong = wrong + 1 where id = invite.id;
    return 'wrong';
  end if;

  update public.pair_invites set used_at = now() where id = invite.id;
  delete from public.pair_tries where user_id = person;
  insert into public.gallery_members (user_id) values (person);
  -- A profile in the color the other one doesn't have. The other phone hears about it and shows them at once.
  insert into public.member_profiles (user_id, color)
  values (person, case when exists (select 1 from public.member_profiles p where p.color = '#f78b64') then '#8636ce' else '#f78b64' end)
  on conflict (user_id) do nothing;
  return 'in';
end;
$$;

-- Optional and worth it: Authentication, Hooks, Before User Created, public.guard_signups.
-- Then an account can only be made while a code is waiting, so sign-ups can stay on without strangers filling the project.
create function public.guard_signups(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if (select count(*) from public.gallery_members) < 2
    and exists (select 1 from public.pair_invites i where i.used_at is null and i.expires_at > now() and i.wrong < 20)
  then return '{}'::jsonb; end if;
  return '{"error":{"http_code":403,"message":"No code is waiting"}}'::jsonb;
end;
$$;

revoke all on function public.pair_code_hash(text), public.make_pair_code(uuid), public.new_pair_code(), public.invite_partner(), public.join_pair(text), public.guard_signups(jsonb)
from public, anon, authenticated;
grant execute on function public.invite_partner(), public.join_pair(text) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema public to supabase_auth_admin;
    grant execute on function public.guard_signups(jsonb) to supabase_auth_admin;
  end if;
end $$;
commit;
