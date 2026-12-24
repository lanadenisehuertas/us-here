-- Run once after places.sql. Reminders at any time of day, not only on the hour.
-- The scheduled job has to run every five minutes from now on: see "Turn on notifications" in README.md.
begin;

alter table public.notice_choices add column remind_at time not null default '19:00' check (remind_at <= '23:50');
update public.notice_choices set remind_at = make_time(remind_hour, 0, 0);
-- The hour stays for a phone that still has the older app open. The time decides.

drop function public.notice_settings();
create function public.notice_settings()
returns table (photo boolean, evening boolean, remind_hour smallint, nudge boolean, remind_at time)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query select coalesce(c.photo, true), coalesce(c.evening, true), extract(hour from coalesce(c.remind_at, '19:00'))::smallint, coalesce(c.nudge, true), coalesce(c.remind_at, '19:00')
    from (select auth.uid() as id) me left join public.notice_choices c on c.user_id = me.id;
end;
$$;
create function public.save_notice_time(p_photo boolean, p_evening boolean, p_at time, p_nudge boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.notice_choices (user_id, photo, evening, remind_at, nudge) values (auth.uid(), p_photo, p_evening, p_at, p_nudge)
  on conflict (user_id) do update set photo = excluded.photo, evening = excluded.evening, remind_at = excluded.remind_at, nudge = excluded.nudge;
end;
$$;
-- Same contract as before, for the older app.
create or replace function public.save_notice_settings(p_photo boolean, p_evening boolean, p_hour integer, p_nudge boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_hour not between 6 and 23 then raise exception 'Pick an hour from 6 to 23'; end if;
  perform public.save_notice_time(p_photo, p_evening, make_time(p_hour, 0, 0), p_nudge);
end;
$$;

-- Same contract as before. Due once the time each person picked has come.
create or replace function public.claim_evening_notices()
returns table (endpoint text, p256dh text, auth text, plan_title text, plan_starts time, photo_open boolean, partner_name text, partner_in boolean)
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  this_time time := (now() at time zone 'Asia/Manila')::time;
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
      where coalesce(c.evening, true) and coalesce(c.remind_at, '19:00') <= this_time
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

revoke all on function public.notice_settings(), public.save_notice_time(boolean, boolean, time, boolean) from public, anon, authenticated;
grant execute on function public.notice_settings(), public.save_notice_time(boolean, boolean, time, boolean) to authenticated;
commit;
