-- Run once after plans.sql. Phones that asked for notifications, and what each person wants to hear about.
begin;

-- An endpoint is a private address for one phone. Nobody can read this table, not even the owner.
create table public.notice_devices (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  seen_at timestamptz not null default now()
);
create table public.notice_choices (
  user_id uuid primary key references auth.users(id) on delete cascade,
  photo boolean not null default true,
  evening boolean not null default true
);
-- One row per person, day and kind, so nothing is ever sent twice.
create table public.notice_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('photo', 'evening')),
  primary key (user_id, day, kind)
);
alter table public.notice_devices enable row level security;
alter table public.notice_choices enable row level security;
alter table public.notice_log enable row level security;
revoke all on public.notice_devices, public.notice_choices, public.notice_log from public, anon, authenticated;

-- A phone belongs to whoever signed in on it last. Each person keeps their five most recent phones.
create function public.save_notice_device(p_endpoint text, p_key text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.notice_devices (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_key, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, seen_at = now();
  delete from public.notice_devices d where d.user_id = auth.uid() and d.endpoint not in (
    select k.endpoint from public.notice_devices k where k.user_id = auth.uid() order by k.seen_at desc, k.endpoint = p_endpoint desc limit 5
  );
end;
$$;
create function public.drop_notice_device(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.notice_devices where endpoint = p_endpoint and user_id = (select auth.uid());
$$;
create function public.notice_settings()
returns table (photo boolean, evening boolean) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query select coalesce(c.photo, true), coalesce(c.evening, true)
    from (select auth.uid() as id) me left join public.notice_choices c on c.user_id = me.id;
end;
$$;
create function public.save_notice_settings(p_photo boolean, p_evening boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.notice_choices (user_id, photo, evening) values (auth.uid(), p_photo, p_evening)
  on conflict (user_id) do update set photo = excluded.photo, evening = excluded.evening;
end;
$$;

-- The next three are for the notify function only. Claiming marks a notice as sent before it goes out:
-- missing one now and then is better than sending it twice.
-- First photo of the day only: a retake stays quiet.
create function public.claim_photo_notice(p_from uuid)
returns table (endpoint text, p256dh text, auth text, from_name text, both_in boolean)
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  partner uuid;
begin
  if not exists (select 1 from public.gallery_members m where m.user_id = p_from) then return; end if;
  if not exists (select 1 from public.daily_photos d where d.day = today and d.user_id = p_from and d.removed_at is null) then return; end if;
  select m.user_id into partner from public.gallery_members m where m.user_id <> p_from order by m.user_id limit 1;
  if partner is null or exists (select 1 from public.notice_choices c where c.user_id = partner and not c.photo) then return; end if;
  if not exists (select 1 from public.notice_devices n where n.user_id = partner) then return; end if;
  insert into public.notice_log (user_id, day, kind) values (partner, today, 'photo') on conflict do nothing;
  if not found then return; end if;
  return query
    select n.endpoint, n.p256dh, n.auth, coalesce(p.name, ''),
      exists (select 1 from public.daily_photos d where d.day = today and d.user_id = partner and d.removed_at is null)
    from public.notice_devices n left join public.member_profiles p on p.user_id = p_from
    where n.user_id = partner;
end;
$$;

-- One evening message at most: tomorrow's plan, today's missing photo, or both together.
-- Once nobody has posted for three days, the photo reminder stops until someone does.
create function public.claim_evening_notices()
returns table (endpoint text, p256dh text, auth text, plan_title text, plan_starts time, photo_open boolean)
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  next_title text;
  next_starts time;
  active boolean := exists (select 1 from public.daily_photos d where d.day >= today - 3 and d.removed_at is null);
begin
  select l.title, l.starts into next_title, next_starts from public.plans l
    where l.day = today + 1 and l.memory_id is null and l.removed_at is null order by l.starts nulls last, l.created_at limit 1;
  return query
    with waiting as (
      select m.user_id, active and not exists (
        select 1 from public.daily_photos d where d.day = today and d.user_id = m.user_id and d.removed_at is null
      ) as photo_missing
      from public.gallery_members m left join public.notice_choices c on c.user_id = m.user_id
      where coalesce(c.evening, true) and exists (select 1 from public.notice_devices n where n.user_id = m.user_id)
    ), claimed as (
      insert into public.notice_log (user_id, day, kind)
      select w.user_id, today, 'evening' from waiting w where w.photo_missing or next_title is not null
      on conflict do nothing returning user_id
    )
    select n.endpoint, n.p256dh, n.auth, next_title, next_starts, w.photo_missing
    from claimed c join waiting w on w.user_id = c.user_id join public.notice_devices n on n.user_id = c.user_id;
end;
$$;
-- The push service says this phone is gone. The key has to match too, in case the phone has just signed up again.
create function public.forget_notice_device(p_endpoint text, p_key text)
returns void language sql security definer set search_path = '' as $$
  delete from public.notice_devices where endpoint = p_endpoint and p256dh = p_key;
$$;

revoke all on function public.save_notice_device(text, text, text), public.drop_notice_device(text), public.notice_settings(),
  public.save_notice_settings(boolean, boolean), public.claim_photo_notice(uuid), public.claim_evening_notices(), public.forget_notice_device(text, text)
from public, anon, authenticated;
grant execute on function public.save_notice_device(text, text, text), public.drop_notice_device(text), public.notice_settings(),
  public.save_notice_settings(boolean, boolean) to authenticated;
grant execute on function public.claim_photo_notice(uuid), public.claim_evening_notices(), public.forget_notice_device(text, text) to service_role;
commit;
