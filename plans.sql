-- Run once after avatars.sql. Dates the two of you want to go on.
begin;

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users(id),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  link text not null default '' check (link = '' or (link ~ '^https://' and char_length(link) <= 1024)),
  place text not null default '' check (char_length(place) <= 120),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  day date,
  starts time,
  price_low numeric(12,2) check (price_low >= 0),
  price_high numeric(12,2) check (price_high >= 0),
  currency text not null default 'PHP' check (currency ~ '^[A-Z]{3}$'),
  price_for text not null default 'person' check (price_for in ('person', 'total')),
  price_seen date,
  steps text not null default '' check (char_length(steps) <= 4000),
  note text not null default '' check (char_length(note) <= 1200),
  version integer not null default 1,
  memory_id uuid references public.memories(id) on delete set null,
  went_at timestamptz,
  removed_at timestamptz,
  removed_by uuid,
  created_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  check (starts is null or day is not null),
  check (price_high is null or (price_low is not null and price_high >= price_low))
);
create index plans_ahead_idx on public.plans (day, created_at desc) where went_at is null and removed_at is null;

alter table public.plans enable row level security;
revoke all on public.plans from public, anon, authenticated;
grant select on public.plans to authenticated;
grant insert (id, created_by, title, link, place, latitude, longitude, day, starts, price_low, price_high, currency, price_for, price_seen, steps, note)
  on public.plans to authenticated;
grant update (title, link, place, latitude, longitude, day, starts, price_low, price_high, currency, price_for, price_seen, steps, note)
  on public.plans to authenticated;

create policy "Our members read plans" on public.plans
for select to authenticated using ((select public.is_gallery_member()));
create policy "Our members add plans" on public.plans
for insert to authenticated with check ((select public.is_gallery_member()) and created_by = (select auth.uid()));
create policy "Our members edit shared plans" on public.plans
for update to authenticated using ((select public.is_gallery_member())) with check ((select public.is_gallery_member()));

-- The app saves against the version it opened, so a second save can't silently replace the first.
create function public.bump_plan_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;
create trigger plans_version before update on public.plans
for each row execute function public.bump_plan_version();

-- Turns a plan into a kept date once. Doing it again returns the same date, restored if it had been deleted.
-- A finished plan keeps its note and its whole itinerary, so a date's note has room for both.
alter table public.memories drop constraint memories_note_check,
  add constraint memories_note_check check (char_length(note) <= 5300);

create function public.finish_plan(p_id uuid, p_day date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  plan public.plans%rowtype;
  album uuid;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if p_day is null or p_day > (now() at time zone 'Asia/Manila')::date then raise exception 'That day has not happened yet'; end if;
  select * into plan from public.plans where id = p_id and removed_at is null for update;
  if not found then raise exception 'Plan not found'; end if;
  if plan.memory_id is not null then
    update public.memories set removed_at = null, removed_by = null where id = plan.memory_id and removed_at is not null;
    return plan.memory_id;
  end if;
  insert into public.memories (created_by, title, date, place, note, latitude, longitude)
  values (auth.uid(), btrim(plan.title), p_day, plan.place,
    left(concat_ws(E'\n\n', nullif(plan.note, ''), nullif(plan.steps, '')), 5300), plan.latitude, plan.longitude)
  returning id into album;
  update public.plans set memory_id = album, went_at = now(), day = p_day where id = p_id;
  return album;
end;
$$;

-- Same contract as in together.sql, plus plans.
create or replace function public.set_removed(p_kind text, p_id uuid, p_removed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  stamp timestamptz := case when p_removed then now() end;
  actor uuid := case when p_removed then auth.uid() end;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if p_kind = 'date' then
    update public.memories set removed_at = stamp, removed_by = actor where id = p_id;
  elsif p_kind = 'promise' then
    update public.promises set removed_at = stamp, removed_by = actor where id = p_id;
  elsif p_kind = 'plan' then
    update public.plans set removed_at = stamp, removed_by = actor where id = p_id;
  elsif p_kind = 'photo' then
    update public.photos set removed_at = stamp, removed_by = actor
    where id = p_id and uploaded_by = member_id;
  elsif p_kind = 'song' then
    update public.music_shares set removed_at = stamp, removed_by = actor
    where id = p_id and user_id = member_id;
  else
    raise exception 'Unknown kind';
  end if;
  if not found then raise exception 'Not yours to change'; end if;
end;
$$;

-- Reading a link costs a little each time, so each person gets 20 a day. No one can reset their own count.
create table public.link_reads (
  user_id uuid not null references auth.users(id),
  day date not null,
  used integer not null default 1,
  primary key (user_id, day)
);
alter table public.link_reads enable row level security;
revoke all on public.link_reads from public, anon, authenticated;
create function public.use_link_read()
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.link_reads as reads (user_id, day) values (auth.uid(), (now() at time zone 'Asia/Manila')::date)
  on conflict (user_id, day) do update set used = reads.used + 1 where reads.used < 20;
  return found;
end;
$$;

revoke all on function public.use_link_read(), public.bump_plan_version(), public.finish_plan(uuid, date), public.set_removed(text, uuid, boolean)
from public, anon, authenticated;
grant execute on function public.use_link_read(), public.finish_plan(uuid, date), public.set_removed(text, uuid, boolean) to authenticated;

alter publication supabase_realtime add table public.plans;
commit;
