-- Run once after notes.sql, before widget-3.sql. The day the two of you got together, shared by both.
begin;
create table public.pair_facts (
  only_one boolean primary key default true check (only_one),
  since date check (since >= '1950-01-01')
);
alter table public.pair_facts enable row level security;
revoke all on public.pair_facts from public, anon, authenticated;

create function public.pair_since()
returns date language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return (select f.since from public.pair_facts f);
end;
$$;
-- Either person can set, change or clear it.
create function public.save_pair_since(p_since date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if p_since > (now() at time zone 'Asia/Manila')::date then raise exception 'Not a day yet'; end if;
  insert into public.pair_facts (since) values (p_since) on conflict (only_one) do update set since = excluded.since;
end;
$$;
revoke all on function public.pair_since(), public.save_pair_since(date) from public, anon, authenticated;
grant execute on function public.pair_since(), public.save_pair_since(date) to authenticated;
commit;
