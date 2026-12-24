-- Run once after shots.sql. One code lets both of you in. Before this, the second person needed a second code, which nobody expects.
begin;

-- How many people a code still lets in. Codes made in the app before this were for one.
alter table public.pair_invites add column seats integer not null default 1 check (seats between 1 and 2);
update public.pair_invites set seats = 2 where made_by is null and used_at is null and not exists (select 1 from public.gallery_members);

create or replace function public.make_pair_code(p_by uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  -- These bytes of a version 4 uuid are fully random. The two that hold its version are left out.
  random_bytes bytea := uuid_send(gen_random_uuid());
  code text := '';
  place integer;
  free integer;
begin
  perform pg_advisory_xact_lock(7238);
  free := 2 - (select count(*) from public.gallery_members m where m.left_at is null);
  if free < 1 then raise exception 'Both of you are already in'; end if;
  foreach place in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
    code := code || substr(letters, (get_byte(random_bytes, place) & 31) + 1, 1);
  end loop;
  delete from public.pair_invites where used_at is null;
  insert into public.pair_invites (code_hash, made_by, seats, expires_at) values (public.pair_code_hash(code), p_by, free, now() + interval '7 days');
  return substr(code, 1, 4) || ' ' || substr(code, 5);
end;
$$;

-- Someone who left still has a row here, so that what they sent keeps its sender. They are no member any more.
alter table public.gallery_members add column left_at timestamptz;
create or replace function public.is_gallery_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.gallery_members m where m.user_id = (select auth.uid()) and m.left_at is null);
$$;

-- Same answers as before, and one more: 'again' for someone who takes the place that was left. Their new email and password now belong to the
-- old account, with everything that hangs on it, so the app signs in once more.
create or replace function public.join_pair(p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  invite public.pair_invites;
  mine public.pair_tries;
  empty uuid;
begin
  if person is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(7238);
  if exists (select 1 from public.gallery_members m where m.user_id = person and m.left_at is null) then return 'in'; end if;
  if (select count(*) from public.gallery_members m where m.left_at is null) >= 2 then return 'full'; end if;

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

  -- The same code waits a week for the other one, and only while there is a place.
  if invite.seats > 1 then update public.pair_invites set seats = 1, wrong = 0, expires_at = now() + interval '7 days' where id = invite.id;
  else update public.pair_invites set used_at = now() where id = invite.id; end if;
  delete from public.pair_tries where user_id = person;

  select m.user_id into empty from public.gallery_members m where m.left_at is not null order by m.left_at limit 1;
  if empty is not null then
    perform public.take_place(person, empty);
    return 'again';
  end if;
  insert into public.gallery_members (user_id) values (person);
  -- A profile in the color the other one doesn't have. The other phone hears about it and shows them at once.
  insert into public.member_profiles (user_id, color)
  values (person, case when exists (select 1 from public.member_profiles p where p.color = '#f78b64') then '#8636ce' else '#f78b64' end)
  on conflict (user_id) do nothing;
  return 'in';
end;
$$;

-- The new login moves onto the account that was left, and the empty new account goes.
create function public.take_place(p_new uuid, p_old uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  login_email text;
  login_password text;
begin
  select u.email, u.encrypted_password into login_email, login_password from auth.users u where u.id = p_new;
  delete from auth.users where id = p_new;
  update auth.users set email = login_email, encrypted_password = login_password, email_confirmed_at = now(), banned_until = null, updated_at = now() where id = p_old;
  delete from auth.identities where user_id = p_old;
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (p_old::text, p_old, jsonb_build_object('sub', p_old::text, 'email', login_email, 'email_verified', false, 'phone_verified', false), 'email', now(), now(), now());
  update public.gallery_members set left_at = null where user_id = p_old;
  insert into public.member_profiles (user_id, color)
  values (p_old, case when exists (select 1 from public.member_profiles p where p.color = '#f78b64') then '#8636ce' else '#f78b64' end)
  on conflict (user_id) do update set updated_at = now();
end;
$$;

-- Whether the code on this phone still opens the door, so the app can show the same one again instead of making another.
create function public.pair_code_open(p_code text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return exists (select 1 from public.pair_invites i where i.used_at is null and i.expires_at > now() and i.wrong < 20 and i.code_hash = public.pair_code_hash(p_code));
end;
$$;

create or replace function public.guard_signups(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if (select count(*) from public.gallery_members m where m.left_at is null) < 2
    and exists (select 1 from public.pair_invites i where i.used_at is null and i.expires_at > now() and i.wrong < 20)
  then return '{}'::jsonb; end if;
  return '{"error":{"http_code":403,"message":"No code is waiting"}}'::jsonb;
end;
$$;

revoke all on function public.take_place(uuid, uuid), public.pair_code_open(text) from public, anon, authenticated;
grant execute on function public.pair_code_open(text) to authenticated;
commit;
