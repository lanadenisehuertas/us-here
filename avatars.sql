-- Run once after together.sql. Each person dresses only the other one.
begin;

-- A look is a flat list of part names. The app draws them, so no markup is ever stored.
create function public.is_look(p_look jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p_look is null or (
    jsonb_typeof(p_look) = 'object' and length(p_look::text) <= 2000
    and not exists (
      select 1 from jsonb_each(case when jsonb_typeof(p_look) = 'object' then p_look else '{}' end) as part
      where part.key !~ '^[A-Za-z0-9]{1,20}$' or jsonb_typeof(part.value) <> 'string'
        or (part.value #>> '{}') !~ '^[A-Za-z0-9]{1,20}$'
    )
  );
$$;

alter table public.member_profiles
  add column look jsonb check (public.is_look(look)),
  add column look_at timestamptz;

-- Two more columns than before. Older clients ignore them.
drop function public.pair_profiles();
create function public.pair_profiles()
returns table (user_id uuid, name text, color text, hair text, look jsonb, look_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query
    select m.user_id, p.name, p.color, p.hair, p.look, p.look_at
    from public.gallery_members m
    left join public.member_profiles p on p.user_id = m.user_id
    order by m.user_id;
end;
$$;

-- There is no way to pass a user: the look always goes to the other member. Null undresses them.
create function public.dress_partner(p_look jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  partner uuid;
  is_first boolean;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if not public.is_look(p_look) then raise exception 'Invalid look'; end if;
  select m.user_id into partner from public.gallery_members m where m.user_id <> auth.uid() order by m.user_id limit 1;
  if partner is null then raise exception 'No partner yet'; end if;
  is_first := partner < auth.uid();
  -- A member without a profile row gets the same starter color the app shows for them.
  insert into public.member_profiles (user_id, color, hair, look, look_at)
  values (partner, case when is_first then '#8636ce' else '#f78b64' end, case when is_first then 'none' else 'tuft' end, p_look, now())
  on conflict (user_id) do update set look = excluded.look, look_at = excluded.look_at;
end;
$$;

revoke all on function public.is_look(jsonb), public.pair_profiles(), public.dress_partner(jsonb) from public, anon, authenticated;
grant execute on function public.pair_profiles(), public.dress_partner(jsonb) to authenticated;
commit;
