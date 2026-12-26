-- Run once after widget-5.sql. A person can have up to six widgets, each with its own two sides, color, style, bottom line and name.
-- The first one stays in widget_looks, so older apps and widgets go on as before. The others live here and keep their number for good.
begin;
create table public.widget_extras (
  user_id uuid not null references public.widget_looks(user_id) on delete cascade,
  slot smallint not null check (slot between 2 and 6),
  layout text not null check (
    layout ~ '^(pair|them|drawn|count|since|days|note|song|promise)(-(pair|them|drawn|count|since|days|note|song|promise))?$'
    and split_part(layout, '-', 1) <> split_part(layout, '-', 2)),
  ground text not null check (ground ~ '^(dark|paper|theirs|mine)(-glass|-clear)?$'),
  foot text not null check (foot in ('date', 'promise', 'kept', 'none', 'since')),
  title text not null check (title = btrim(title) and char_length(title) <= 14),
  style text not null check (style in ('soft', 'dots')),
  primary key (user_id, slot)
);
alter table public.widget_extras enable row level security;
revoke all on public.widget_extras from public, anon, authenticated;

create function public.widget_extra_looks()
returns table (slot smallint, layout text, ground text, foot text, title text, style text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query select x.slot, x.layout, x.ground, x.foot, x.title, x.style from public.widget_extras x where x.user_id = auth.uid() order by x.slot;
end;
$$;
create function public.save_widget_extra(p_slot integer, p_layout text, p_ground text, p_foot text, p_title text, p_style text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  -- Erasing the first look takes the others with it, so there has to be one.
  insert into public.widget_looks (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  insert into public.widget_extras (user_id, slot, layout, ground, foot, title, style) values (auth.uid(), p_slot, p_layout, p_ground, p_foot, btrim(p_title), p_style)
  on conflict (user_id, slot) do update set layout = excluded.layout, ground = excluded.ground, foot = excluded.foot, title = excluded.title, style = excluded.style;
end;
$$;
create function public.drop_widget_extra(p_slot integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  delete from public.widget_extras x where x.user_id = auth.uid() and x.slot = p_slot;
end;
$$;

-- The same snapshot as widget_snapshot_with(), plus every other look by its number and what those show.
create function public.widget_snapshot_all(p_also text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  wanted text;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  -- Each kind once, and only those that need something of their own.
  select string_agg(distinct w.word, '-') into wanted from (
    select unnest(string_to_array(left(coalesce(p_also, ''), 120), '-')) as word
    union all select unnest(string_to_array(x.layout, '-') || x.foot) from public.widget_extras x where x.user_id = me
  ) w where w.word in ('since', 'days', 'note', 'song', 'promise', 'drawn');
  return public.widget_snapshot_with(wanted) || jsonb_build_object('looks', coalesce((
    select jsonb_object_agg(x.slot::text, jsonb_build_object('layout', x.layout, 'ground', x.ground, 'foot', x.foot, 'title', x.title, 'style', x.style))
    from public.widget_extras x where x.user_id = me), '{}'::jsonb));
end;
$$;
revoke all on function public.widget_extra_looks(), public.save_widget_extra(integer, text, text, text, text, text), public.drop_widget_extra(integer), public.widget_snapshot_all(text) from public, anon, authenticated;
grant execute on function public.widget_extra_looks(), public.save_widget_extra(integer, text, text, text, text, text), public.drop_widget_extra(integer), public.widget_snapshot_all(text) to authenticated;
commit;
