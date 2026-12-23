-- Run once after widget.sql. Lets the app show how full the photo storage is, as one number.
begin;
create function public.storage_used()
returns bigint language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o where o.bucket_id = 'date-photos');
end;
$$;
revoke all on function public.storage_used() from public, anon, authenticated;
grant execute on function public.storage_used() to authenticated;
commit;
