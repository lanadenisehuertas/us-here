-- Run once after asks.sql. Each person picks how their own widget looks. The app, the Android widget and the iPhone widget all read it here.
begin;

create table public.widget_looks (
  user_id uuid primary key references public.gallery_members(user_id) on delete cascade,
  layout text not null default 'pair' check (layout in ('pair', 'them', 'drawn', 'count')),
  ground text not null default 'dark' check (ground in ('dark', 'paper', 'theirs', 'mine')),
  foot text not null default 'date' check (foot in ('date', 'promise', 'kept', 'none')),
  title text not null default 'us, here' check (title = btrim(title) and char_length(title) <= 14),
  -- The two dressed-up people as one small picture, drawn by the app. drawn_of says which outfits it shows.
  drawn text check (drawn ~ '^[A-Za-z0-9+/]+=*$' and length(drawn) <= 160000),
  drawn_of text check (length(drawn_of) <= 64)
);
alter table public.widget_looks enable row level security;
revoke all on public.widget_looks from public, anon, authenticated;

create function public.widget_look()
returns table (layout text, ground text, foot text, title text, drawn_of text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query select coalesce(w.layout, 'pair'), coalesce(w.ground, 'dark'), coalesce(w.foot, 'date'), coalesce(w.title, 'us, here'), w.drawn_of
    from (select auth.uid() as id) me left join public.widget_looks w on w.user_id = me.id;
end;
$$;
create function public.save_widget_look(p_layout text, p_ground text, p_foot text, p_title text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.widget_looks (user_id, layout, ground, foot, title) values (auth.uid(), p_layout, p_ground, p_foot, btrim(p_title))
  on conflict (user_id) do update set layout = excluded.layout, ground = excluded.ground, foot = excluded.foot, title = excluded.title;
end;
$$;
create function public.save_widget_drawing(p_drawn text, p_of text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  insert into public.widget_looks (user_id, drawn, drawn_of) values (auth.uid(), p_drawn, p_of)
  on conflict (user_id) do update set drawn = excluded.drawn, drawn_of = excluded.drawn_of;
end;
$$;

-- Same contract as before, with more in it. The drawing and the promise are only sent when the widget shows them.
create or replace function public.widget_snapshot()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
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
    'look', jsonb_build_object('layout', coalesce(chosen.layout, 'pair'), 'ground', coalesce(chosen.ground, 'dark'), 'foot', coalesce(chosen.foot, 'date'), 'title', coalesce(chosen.title, 'us, here')),
    'kept', (select count(*) from public.memories m where m.pair_day is not null and m.removed_at is null),
    'promise', case when chosen.foot = 'promise' then (select left(p.body, 80) from public.promises p
      where p.kept_at is null and p.removed_at is null order by p.created_at desc, p.id desc limit 1) end,
    'drawn', case when chosen.layout = 'drawn' then chosen.drawn end
  );
end;
$$;

revoke all on function public.widget_look(), public.save_widget_look(text, text, text, text), public.save_widget_drawing(text, text) from public, anon, authenticated;
grant execute on function public.widget_look(), public.save_widget_look(text, text, text, text), public.save_widget_drawing(text, text) to authenticated;
commit;
