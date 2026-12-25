-- Run once after notices-5.sql. A phone can have several widgets, each showing one thing of its own.
-- The same snapshot as widget_snapshot(), plus what those other widgets need, named like "note-song".
begin;
create function public.widget_snapshot_with(p_also text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
  first date := date_trunc('month', now() at time zone 'Asia/Manila')::date;
  them uuid;
  chosen public.widget_looks%rowtype;
  shown text[];
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  select m.user_id into them from public.gallery_members m where m.user_id <> me order by m.left_at is not null, m.user_id limit 1;
  select * into chosen from public.widget_looks w where w.user_id = me;
  -- What this person picked, and what the phone's other widgets show. Words that aren't kinds match nothing.
  shown := string_to_array(coalesce(chosen.layout, 'pair'), '-') || string_to_array(left(coalesce(p_also, ''), 120), '-');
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
    'since', case when chosen.foot = 'since' or 'since' = any(shown) then (select f.since from public.pair_facts f) end,
    'promise', case when chosen.foot = 'promise' or 'promise' = any(shown) then (select left(p.body, 160) from public.promises p
      where p.kept_at is null and p.removed_at is null order by p.created_at desc, p.id desc limit 1) end,
    'note', case when 'note' = any(shown) then (select a.body from public.asks a
      where a.kind = 'note' and a.from_user = them and a.removed_at is null and a.send_at between now() - interval '7 days' and now() order by a.send_at desc limit 1) end,
    'song', case when 'song' = any(shown) then (select jsonb_build_object('title', coalesce(nullif(s.title, ''), nullif(s.label, ''), 'A song'), 'mine', s.user_id = me) from public.music_shares s
      where s.removed_at is null order by s.created_at desc limit 1) end,
    -- One letter for each day so far: k kept, b both photos, m only mine, t only theirs, n nothing.
    'month', case when 'days' = any(shown) then (select string_agg(case
        when exists (select 1 from public.memories k where k.pair_day = g.day and k.removed_at is null) then 'k'
        when mine.day is not null and theirs.day is not null then 'b' when mine.day is not null then 'm' when theirs.day is not null then 't' else 'n' end, '' order by g.day)
      from (select first + n as day from generate_series(0, today - first) n) g
      left join public.daily_photos mine on mine.day = g.day and mine.user_id = me and mine.removed_at is null
      left join public.daily_photos theirs on theirs.day = g.day and theirs.user_id = them and theirs.removed_at is null) end,
    'drawn', case when 'drawn' = any(shown) then chosen.drawn end
  );
end;
$$;
revoke all on function public.widget_snapshot_with(text) from public, anon, authenticated;
grant execute on function public.widget_snapshot_with(text) to authenticated;
commit;
