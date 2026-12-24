-- Run once after link-2.sql. Deleting your own account. The email, the password and every signed-in phone go for good.
-- What was sent either stays for the other one or is erased first. Dates, plans and promises belong to both and always stay.
begin;

-- One more column than before: whether that person has left. Older clients ignore it.
drop function public.pair_profiles();
create function public.pair_profiles()
returns table (user_id uuid, name text, color text, hair text, look jsonb, look_at timestamptz, gone boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query
    select m.user_id, p.name, p.color, p.hair, p.look, p.look_at, m.left_at is not null
    from public.gallery_members m
    left join public.member_profiles p on p.user_id = m.user_id
    order by m.user_id;
end;
$$;

-- An unlocked phone in somebody else's hand is not enough: the password has to have been typed in the last ten minutes.
create function public.just_signed_in()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end) a
    where a ->> 'method' = 'password' and (a ->> 'timestamp')::numeric > extract(epoch from now()) - 600
  );
$$;

-- Every photo, note, song, ask and answer of this person. Answers with the files that nothing points to any more, so the app can clear them away.
-- It can run again: a second time it only names what is still lying around.
create function public.erase_mine()
returns setof text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if not public.just_signed_in() then raise exception 'Password needed'; end if;
  delete from public.photos where uploaded_by = me;
  delete from public.daily_photos where user_id = me;
  delete from public.day_shots where user_id = me;
  delete from public.music_shares where user_id = me;
  delete from public.asks where from_user = me;
  delete from public.day_answers where user_id = me;
  delete from public.stored_files where user_id = me;
  delete from public.widget_looks where user_id = me;
  delete from public.member_profiles where user_id = me;
  return query select o.name from storage.objects o where o.bucket_id = 'date-photos' and split_part(o.name, '/', 1) = me::text;
end;
$$;

create function public.leave_pair()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if not public.just_signed_in() then raise exception 'Password needed'; end if;
  perform pg_advisory_xact_lock(7238);
  update public.gallery_members set left_at = now() where user_id = me;
  -- The other phone hears about it through the profile. A person who erased everything has none.
  update public.member_profiles set updated_at = now() where user_id = me;
  delete from public.pair_invites where made_by = me and used_at is null;
  delete from public.notice_devices where user_id = me;
  delete from public.notice_choices where user_id = me;
  delete from public.notice_log where user_id = me;
  delete from auth.sessions where user_id = me;
  delete from auth.identities where user_id = me;
  -- A blank stays behind under the same number, because shared dates and promises point to it. Nobody can sign in with it.
  update auth.users set email = 'left-' || me::text || '@us-here.invalid', encrypted_password = '', phone = null, raw_user_meta_data = '{}'::jsonb,
    email_change = '', recovery_token = '', confirmation_token = '', banned_until = now() + interval '100 years', updated_at = now()
  where id = me;
end;
$$;

-- A file goes only when it is this person's own and nothing points to it. That now covers daily photos as well.
alter policy "Members can clean up their uploads" on storage.objects using (
  bucket_id = 'date-photos' and (select public.is_gallery_member())
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (select 1 from public.photos p where p.original_path = storage.objects.name or p.preview_path = storage.objects.name)
  and not exists (select 1 from public.daily_photos d where d.photo_path = storage.objects.name)
  and not exists (select 1 from public.day_shots s where s.photo_path = storage.objects.name)
);

revoke all on function public.pair_profiles(), public.just_signed_in(), public.erase_mine(), public.leave_pair() from public, anon, authenticated;
grant execute on function public.pair_profiles(), public.erase_mine(), public.leave_pair() to authenticated;
commit;
