-- Run once after since.sql. Short notes to each other, songs that can be heard in the app, and more kinds of widget.
begin;

/* A note is sent the way an ask is, so it can be taken back, answered with a heart, and announced once. */
do $$
declare rule record;
begin
  for rule in select conname from pg_constraint where conrelid = 'public.asks'::regclass and contype = 'c' and (pg_get_constraintdef(oid) like '%body%' or pg_get_constraintdef(oid) like '%thinking%') loop
    execute format('alter table public.asks drop constraint %I', rule.conname);
  end loop;
end;
$$;
alter table public.asks
  add constraint asks_kind_known check (kind in ('hug', 'kiss', 'call', 'come', 'food', 'date', 'quiet', 'thinking', 'water', 'eat', 'sleep', 'home', 'own', 'note')),
  add constraint asks_body_fits check (body = btrim(body) and char_length(body) <= case when kind = 'note' then 160 else 80 end and (kind in ('own', 'note')) = (body <> ''));

/* Which track the sender meant, as its public number in Apple's catalog. The app asks for a short clip of it when someone taps play. */
alter table public.music_shares
  add column title text not null default '' check (char_length(title) <= 160),
  add column clip text check (clip ~ '^[0-9]{1,15}$');

alter table public.widget_looks
  drop constraint if exists widget_looks_layout_check,
  drop constraint if exists widget_looks_foot_check,
  add constraint widget_looks_foot_check check (foot in ('date', 'promise', 'kept', 'none', 'since')),
  add constraint widget_looks_layout_check check (layout in ('pair', 'them', 'drawn', 'count', 'note', 'days', 'song', 'promise')),
  add column style text not null default 'soft' check (style in ('soft', 'dots'));

drop function public.widget_look();
create function public.widget_look()
returns table (layout text, ground text, foot text, title text, style text, drawn_of text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query select coalesce(w.layout, 'pair'), coalesce(w.ground, 'dark'), coalesce(w.foot, 'date'), coalesce(w.title, 'us, here'), coalesce(w.style, 'soft'), w.drawn_of
    from (select auth.uid() as id) me left join public.widget_looks w on w.user_id = me.id;
end;
$$;
create function public.save_widget_look(p_layout text, p_ground text, p_foot text, p_title text, p_style text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.widget_looks (user_id, layout, ground, foot, title, style) values (auth.uid(), p_layout, p_ground, p_foot, btrim(p_title), p_style)
  on conflict (user_id) do update set layout = excluded.layout, ground = excluded.ground, foot = excluded.foot, title = excluded.title, style = excluded.style;
end;
$$;

-- Same contract as before, with more in it. A note, a song, the month or a promise is only sent when this person's widget shows it.
create or replace function public.widget_snapshot()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
  first date := date_trunc('month', now() at time zone 'Asia/Manila')::date;
  them uuid;
  chosen public.widget_looks%rowtype;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  select m.user_id into them from public.gallery_members m where m.user_id <> me order by m.user_id limit 1;
  select * into chosen from public.widget_looks w where w.user_id = me;
  return jsonb_build_object(
    'day', today,
    'mine', (select d.photo_path from public.daily_photos d where d.day = today and d.user_id = me and d.removed_at is null),
    'theirs', (select d.photo_path from public.daily_photos d where d.day = today and d.user_id = them and d.removed_at is null),
    'my_color', (select p.color from public.member_profiles p where p.user_id = me),
    'their_color', (select p.color from public.member_profiles p where p.user_id = them),
    'their_name', coalesce((select p.name from public.member_profiles p where p.user_id = them), ''),
    'next', (select jsonb_build_object('title', left(l.title, 80), 'day', l.day) from public.plans l
      where l.day >= today and l.memory_id is null and l.removed_at is null
      order by l.day, l.starts nulls last, l.created_at limit 1),
    'look', jsonb_build_object('layout', coalesce(chosen.layout, 'pair'), 'ground', coalesce(chosen.ground, 'dark'), 'foot', coalesce(chosen.foot, 'date'), 'title', coalesce(chosen.title, 'us, here'), 'style', coalesce(chosen.style, 'soft')),
    'kept', (select count(*) from public.memories m where m.pair_day is not null and m.removed_at is null),
    'since', case when chosen.foot = 'since' then (select f.since from public.pair_facts f) end,
    'promise', case when chosen.foot = 'promise' or chosen.layout = 'promise' then (select left(p.body, 160) from public.promises p
      where p.kept_at is null and p.removed_at is null order by p.created_at desc, p.id desc limit 1) end,
    'note', case when chosen.layout = 'note' then (select a.body from public.asks a
      where a.kind = 'note' and a.from_user = them and a.removed_at is null and a.send_at between now() - interval '7 days' and now() order by a.send_at desc limit 1) end,
    'song', case when chosen.layout = 'song' then (select jsonb_build_object('title', coalesce(nullif(s.title, ''), nullif(s.label, ''), 'A song'), 'mine', s.user_id = me) from public.music_shares s
      where s.removed_at is null order by s.created_at desc limit 1) end,
    -- One letter for each day so far: k kept, b both photos, m only mine, t only theirs, n nothing.
    'month', case when chosen.layout = 'days' then (select string_agg(case
        when exists (select 1 from public.memories k where k.pair_day = g.day and k.removed_at is null) then 'k'
        when mine.day is not null and theirs.day is not null then 'b' when mine.day is not null then 'm' when theirs.day is not null then 't' else 'n' end, '' order by g.day)
      from (select first + n as day from generate_series(0, today - first) n) g
      left join public.daily_photos mine on mine.day = g.day and mine.user_id = me and mine.removed_at is null
      left join public.daily_photos theirs on theirs.day = g.day and theirs.user_id = them and theirs.removed_at is null) end,
    'drawn', case when chosen.layout = 'drawn' then chosen.drawn end
  );
end;
$$;

revoke all on function public.widget_look(), public.save_widget_look(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.widget_look(), public.save_widget_look(text, text, text, text, text) to authenticated;
commit;
