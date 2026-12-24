-- Run once after notices-3.sql. One person asks for something, or leaves a small reminder. The other says "on it" or "later".
begin;

create table public.asks (
  id uuid primary key,
  from_user uuid not null references public.gallery_members(user_id) on delete cascade,
  kind text not null check (kind in ('hug', 'kiss', 'call', 'come', 'food', 'date', 'quiet', 'thinking', 'water', 'eat', 'sleep', 'home', 'own')),
  body text not null default '' check (body = btrim(body) and char_length(body) <= 80 and (kind = 'own') = (body <> '')),
  send_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  told_at timestamptz,
  answer text check (answer in ('yes', 'later')),
  answered_at timestamptz,
  answer_told boolean not null default false,
  removed_at timestamptz
);
create index asks_recent on public.asks (send_at desc);
alter table public.asks enable row level security;
revoke all on public.asks from public, anon, authenticated;
grant select on public.asks to authenticated;
-- One set for later stays a surprise until its time.
create policy "Members read asks that are due, and their own" on public.asks
for select to authenticated using ((select public.is_gallery_member()) and (from_user = (select auth.uid()) or send_at <= now()));

-- The phone picks the id, so sending twice on a bad connection makes one.
create function public.send_ask(p_id uuid, p_kind text, p_body text default '', p_send_at timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if exists (select 1 from public.asks a where a.id = p_id and a.from_user = auth.uid()) then return; end if;
  if p_send_at > now() + interval '30 days' then raise exception 'Too far away'; end if;
  perform pg_advisory_xact_lock(7237, hashtext(auth.uid()::text));
  if (select count(*) from public.asks a where a.from_user = auth.uid() and a.created_at > now() - interval '1 day') >= 20 then raise exception 'Enough for today'; end if;
  insert into public.asks (id, from_user, kind, body, send_at)
  values (p_id, auth.uid(), p_kind, btrim(coalesce(p_body, '')), greatest(coalesce(p_send_at, now()), now()));
end;
$$;
-- Only the other person answers. "Later" can still become "yes".
create function public.answer_ask(p_id uuid, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.asks set answer = p_answer, answered_at = now(), answer_told = false
  where id = p_id and from_user <> auth.uid() and send_at <= now() and removed_at is null and answer is distinct from 'yes' and answer is distinct from p_answer;
  if not found and not exists (select 1 from public.asks a where a.id = p_id and a.from_user <> auth.uid() and a.answer = p_answer) then raise exception 'Not yours to answer'; end if;
end;
$$;
create function public.drop_ask(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  update public.asks set removed_at = coalesce(removed_at, now()) where id = p_id and from_user = auth.uid();
  if not found then raise exception 'Not yours to change'; end if;
end;
$$;

-- For the notify function only. An ask is marked as told before it goes out, so it can never ring twice.
-- With no id it takes every one whose time has come, for the scheduler. Anything older than six hours stays quiet.
create function public.claim_asks(p_from uuid default null, p_id uuid default null)
returns table (endpoint text, p256dh text, auth text, from_name text, ask_id uuid, kind text)
language plpgsql security definer set search_path = '' as $$
begin
  if (p_from is null) <> (p_id is null) then return; end if;
  return query
    with due as (
      update public.asks a set told_at = now()
      where a.told_at is null and a.removed_at is null and a.answer is null and a.send_at between now() - interval '6 hours' and now()
        and (p_id is null or (a.id = p_id and a.from_user = p_from))
      returning a.id, a.from_user, a.kind
    )
    select n.endpoint, n.p256dh, n.auth, coalesce(p.name, ''), due.id, due.kind
    from due join public.notice_devices n on n.user_id <> due.from_user
      join public.gallery_members m on m.user_id = n.user_id
      left join public.member_profiles p on p.user_id = due.from_user
      left join public.notice_choices c on c.user_id = n.user_id
    where coalesce(c.nudge, true);
end;
$$;
create function public.claim_answer(p_from uuid, p_id uuid)
returns table (endpoint text, p256dh text, auth text, from_name text, ask_id uuid, kind text, answer text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
    with said as (
      update public.asks a set answer_told = true
      where a.id = p_id and a.from_user <> p_from and a.answer is not null and not a.answer_told and a.removed_at is null
        and exists (select 1 from public.gallery_members m where m.user_id = p_from)
      returning a.id, a.from_user, a.kind, a.answer
    )
    select n.endpoint, n.p256dh, n.auth, coalesce(p.name, ''), said.id, said.kind, said.answer
    from said join public.notice_devices n on n.user_id = said.from_user
      left join public.member_profiles p on p.user_id = p_from
      left join public.notice_choices c on c.user_id = n.user_id
    where coalesce(c.nudge, true);
end;
$$;

revoke all on function public.send_ask(uuid, text, text, timestamptz), public.answer_ask(uuid, text), public.drop_ask(uuid), public.claim_asks(uuid, uuid), public.claim_answer(uuid, uuid)
from public, anon, authenticated;
grant execute on function public.send_ask(uuid, text, text, timestamptz), public.answer_ask(uuid, text), public.drop_ask(uuid) to authenticated;
grant execute on function public.claim_asks(uuid, uuid), public.claim_answer(uuid, uuid) to service_role;
alter publication supabase_realtime add table public.asks;
commit;
