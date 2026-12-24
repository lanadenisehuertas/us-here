-- Run once after notices.sql. Each person picks when to be reminded, and either can nudge the other once a day.
begin;

alter table public.notice_choices
  add column remind_hour smallint not null default 19 check (remind_hour between 6 and 23),
  add column nudge boolean not null default true;
alter table public.notice_log drop constraint notice_log_kind_check;
alter table public.notice_log add constraint notice_log_kind_check check (kind in ('photo', 'evening', 'nudge'));

drop function public.notice_settings();
create function public.notice_settings()
returns table (photo boolean, evening boolean, remind_hour smallint, nudge boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query select coalesce(c.photo, true), coalesce(c.evening, true), coalesce(c.remind_hour, 19::smallint), coalesce(c.nudge, true)
    from (select auth.uid() as id) me left join public.notice_choices c on c.user_id = me.id;
end;
$$;
-- The two-value version stays for a phone that still has the older app open.
create function public.save_notice_settings(p_photo boolean, p_evening boolean, p_hour integer, p_nudge boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.notice_choices (user_id, photo, evening, remind_hour, nudge) values (auth.uid(), p_photo, p_evening, p_hour, p_nudge)
  on conflict (user_id) do update set photo = excluded.photo, evening = excluded.evening, remind_hour = excluded.remind_hour, nudge = excluded.nudge;
end;
$$;

-- Runs every hour. Each person is due once their own hour has come, and the log keeps it to one message a day.
-- Once nobody has posted for three days, the photo reminder stops until someone does.
drop function public.claim_evening_notices();
create function public.claim_evening_notices()
returns table (endpoint text, p256dh text, auth text, plan_title text, plan_starts time, photo_open boolean, partner_name text, partner_in boolean)
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  this_hour integer := extract(hour from now() at time zone 'Asia/Manila');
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
      where coalesce(c.evening, true) and coalesce(c.remind_hour, 19) <= this_hour
        and exists (select 1 from public.notice_devices n where n.user_id = m.user_id)
    ), claimed as (
      insert into public.notice_log (user_id, day, kind)
      select w.user_id, today, 'evening' from waiting w where w.photo_missing or next_title is not null
      on conflict do nothing returning user_id
    )
    select n.endpoint, n.p256dh, n.auth, next_title, next_starts, w.photo_missing, coalesce(p.name, ''),
      exists (select 1 from public.daily_photos d where d.day = today and d.user_id <> c.user_id and d.removed_at is null)
    from claimed c join waiting w on w.user_id = c.user_id join public.notice_devices n on n.user_id = c.user_id
      left join public.gallery_members o on o.user_id <> c.user_id left join public.member_profiles p on p.user_id = o.user_id;
end;
$$;

-- One nudge a day, only while their photo is missing, and only if they allow it. When nothing can be sent, "problem" says why.
create function public.claim_nudge(p_from uuid)
returns table (endpoint text, p256dh text, auth text, from_name text, problem text)
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  partner uuid;
  reason text;
begin
  if not exists (select 1 from public.gallery_members m where m.user_id = p_from) then return; end if;
  select m.user_id into partner from public.gallery_members m where m.user_id <> p_from order by m.user_id limit 1;
  reason := case
    when partner is null then 'nobody'
    when exists (select 1 from public.daily_photos d where d.day = today and d.user_id = partner and d.removed_at is null) then 'in'
    when not exists (select 1 from public.notice_devices n where n.user_id = partner) or exists (select 1 from public.notice_choices c where c.user_id = partner and not c.nudge) then 'off'
  end;
  if reason is null then
    insert into public.notice_log (user_id, day, kind) values (partner, today, 'nudge') on conflict do nothing;
    if not found then reason := 'done'; end if;
  end if;
  if reason is not null then
    return query select null::text, null::text, null::text, null::text, reason;
    return;
  end if;
  return query select n.endpoint, n.p256dh, n.auth, coalesce(p.name, ''), null::text
    from public.notice_devices n left join public.member_profiles p on p.user_id = p_from where n.user_id = partner;
end;
$$;

revoke all on function public.notice_settings(), public.save_notice_settings(boolean, boolean, integer, boolean), public.claim_evening_notices(), public.claim_nudge(uuid)
from public, anon, authenticated;
grant execute on function public.notice_settings(), public.save_notice_settings(boolean, boolean, integer, boolean) to authenticated;
grant execute on function public.claim_evening_notices(), public.claim_nudge(uuid) to service_role;
commit;
