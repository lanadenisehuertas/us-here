-- Run once after notices.sql. The only thing a home-screen widget may ask for: today's pair and the next date.
begin;
create function public.widget_snapshot()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
  them uuid;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  select m.user_id into them from public.gallery_members m where m.user_id <> me order by m.user_id limit 1;
  return jsonb_build_object(
    'day', today,
    'mine', (select d.photo_path from public.daily_photos d where d.day = today and d.user_id = me and d.removed_at is null),
    'theirs', (select d.photo_path from public.daily_photos d where d.day = today and d.user_id = them and d.removed_at is null),
    'my_color', (select p.color from public.member_profiles p where p.user_id = me),
    'their_color', (select p.color from public.member_profiles p where p.user_id = them),
    'their_name', coalesce((select p.name from public.member_profiles p where p.user_id = them), ''),
    'next', (select jsonb_build_object('title', left(l.title, 80), 'day', l.day) from public.plans l
      where l.day >= today and l.memory_id is null and l.removed_at is null
      order by l.day, l.starts nulls last, l.created_at limit 1)
  );
end;
$$;
revoke all on function public.widget_snapshot() from public, anon, authenticated;
grant execute on function public.widget_snapshot() to authenticated;
commit;
