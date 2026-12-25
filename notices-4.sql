-- Run once after notices-3.sql. A notice each time the other one sends something:
-- a song, a date plan, a promise, an answer, a note on a photo, a new outfit, album photos or another photo of the day.
begin;

-- One switch for all of these. Another photo of the day follows the photo switch instead.
alter table public.notice_choices add column news boolean not null default true;

-- One row for each thing that was told, so a retry or a second tap never sends it twice.
create table public.notice_news (
  kind text not null check (kind in ('song', 'plan', 'promise', 'answer', 'note', 'look', 'album', 'shot')),
  ref text not null check (char_length(ref) between 1 and 500),
  user_id uuid not null references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (kind, ref)
);
create index notice_news_recent_idx on public.notice_news (user_id, sent_at desc);
alter table public.notice_news enable row level security;
revoke all on public.notice_news from public, anon, authenticated;

-- Same columns as before and news at the end, so an older app still reads what it knows.
drop function public.notice_settings();
create function public.notice_settings()
returns table (photo boolean, evening boolean, remind_hour smallint, nudge boolean, remind_at time, news boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query select coalesce(c.photo, true), coalesce(c.evening, true), extract(hour from coalesce(c.remind_at, '19:00'))::smallint,
      coalesce(c.nudge, true), coalesce(c.remind_at, '19:00'), coalesce(c.news, true)
    from (select auth.uid() as id) me left join public.notice_choices c on c.user_id = me.id;
end;
$$;

-- The four-value version stays for the older app and leaves news as it was.
create function public.save_notice_time(p_photo boolean, p_evening boolean, p_at time, p_nudge boolean, p_news boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.notice_choices (user_id, photo, evening, remind_at, nudge, news) values (auth.uid(), p_photo, p_evening, p_at, p_nudge, p_news)
  on conflict (user_id) do update set photo = excluded.photo, evening = excluded.evening, remind_at = excluded.remind_at, nudge = excluded.nudge, news = excluded.news;
end;
$$;

-- For the notify function only. It names the sender, never their words: only a plan's or a day's title, like the evening reminder.
-- The database checks that the thing is real, theirs and new, and claims it before anything goes out.
create function public.claim_news(p_from uuid, p_kind text, p_ref text)
returns table (endpoint text, p256dh text, auth text, from_name text, title text, day date, starts time, many integer, flag boolean)
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  fresh timestamptz := now() - interval '15 minutes';
  is_id boolean := p_ref ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
  partner uuid;
  key text := p_ref;
  v_title text;
  v_day date;
  v_starts time;
  v_many integer;
  v_total integer;
  v_flag boolean;
  v_at timestamptz;
begin
  if p_ref is null or char_length(p_ref) > 400 then return; end if;
  if not exists (select 1 from public.gallery_members m where m.user_id = p_from) then return; end if;
  select m.user_id into partner from public.gallery_members m where m.user_id <> p_from order by m.user_id limit 1;
  if partner is null or not exists (select 1 from public.notice_devices n where n.user_id = partner) then return; end if;
  if p_kind = 'shot' then
    if exists (select 1 from public.notice_choices c where c.user_id = partner and not c.photo) then return; end if;
  elsif exists (select 1 from public.notice_choices c where c.user_id = partner and not c.news) then return; end if;
  -- Forty an hour at most, whatever happens.
  if (select count(*) from public.notice_news s where s.user_id = p_from and s.sent_at > now() - interval '1 hour') >= 40 then return; end if;

  if p_kind = 'song' then
    if not is_id or not exists (select 1 from public.music_shares s where s.id = p_ref::uuid and s.user_id = p_from and s.created_at > fresh and s.removed_at is null) then return; end if;
  elsif p_kind = 'plan' then
    if not is_id then return; end if;
    select l.title, l.day, l.starts into v_title, v_day, v_starts from public.plans l
      where l.id = p_ref::uuid and l.created_by = p_from and l.created_at > fresh and l.removed_at is null;
    if not found then return; end if;
  elsif p_kind = 'promise' then
    if not is_id then return; end if;
    select p.made_by into v_title from public.promises p where p.id = p_ref::uuid and p.created_by = p_from and p.created_at > fresh and p.removed_at is null;
    if not found then return; end if;
  elsif p_kind = 'answer' then
    if p_ref <> today::text then return; end if;
    if not exists (select 1 from public.day_answers a where a.day = today and a.user_id = p_from and a.created_at > fresh) then return; end if;
    v_flag := exists (select 1 from public.day_answers a where a.day = today and a.user_id = partner);
  elsif p_kind = 'note' then
    -- The key holds a fingerprint of the words, so a changed note is told again and the same one never.
    select md5(x.note) into v_title from (
      select d.note from public.daily_photos d where d.photo_path = p_ref and d.user_id = p_from and d.removed_at is null
      union all select s.note from public.day_shots s where s.photo_path = p_ref and s.user_id = p_from and s.removed_at is null
      union all select p.note from public.photos p where (p.preview_path = p_ref or p.original_path = p_ref) and p.uploaded_by = p_from and p.removed_at is null
    ) x where x.note <> '' limit 1;
    if v_title is null then return; end if;
    key := p_ref || ':' || v_title;
    v_title := null;
  elsif p_kind = 'look' then
    -- Only the other one can dress someone, so a fresh look on the partner came from the sender.
    select p.look_at into v_at from public.member_profiles p where p.user_id = partner and p.look_at > fresh;
    if v_at is null then return; end if;
    key := partner::text || ':' || v_at::text;
  elsif p_kind = 'album' then
    if not is_id then return; end if;
    select m.title, m.date into v_title, v_day from public.memories m where m.id = p_ref::uuid and m.removed_at is null;
    if not found then return; end if;
    select count(*) filter (where x.created_at > now() - interval '30 minutes'), count(*) into v_many, v_total
      from public.photos x where x.memory_id = p_ref::uuid and x.uploaded_by = p_from and x.removed_at is null;
    if v_many = 0 then return; end if;
    -- Told again once more photos have come in.
    key := p_ref || ':' || v_total::text;
  elsif p_kind = 'shot' then
    -- Another photo of today, once the first one was told. The first goes through claim_photo_notice.
    if not exists (select 1 from public.daily_photos d where d.photo_path = p_ref and d.user_id = p_from and d.day = today and d.updated_at > fresh and d.removed_at is null) then return; end if;
    if not exists (select 1 from public.notice_log l where l.user_id = partner and l.day = today and l.kind = 'photo') then return; end if;
  else
    return;
  end if;

  insert into public.notice_news (kind, ref, user_id) values (p_kind, key, p_from) on conflict do nothing;
  if not found then return; end if;
  return query select n.endpoint, n.p256dh, n.auth, coalesce(pr.name, ''), v_title, v_day, v_starts, v_many, v_flag
    from public.notice_devices n left join public.member_profiles pr on pr.user_id = p_from where n.user_id = partner;
end;
$$;

revoke all on function public.notice_settings(), public.save_notice_time(boolean, boolean, time, boolean, boolean), public.claim_news(uuid, text, text)
from public, anon, authenticated;
grant execute on function public.notice_settings(), public.save_notice_time(boolean, boolean, time, boolean, boolean) to authenticated;
grant execute on function public.claim_news(uuid, text, text) to service_role;
commit;
