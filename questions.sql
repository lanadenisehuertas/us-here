-- Run once after link.sql. One question a day for the two of you. Neither answer shows until both are in.
begin;

create table public.day_answers (
  day date not null,
  user_id uuid not null references public.gallery_members(user_id) on delete cascade,
  question text not null check (char_length(question) between 1 and 160),
  body text not null check (body = btrim(body) and char_length(body) between 1 and 280),
  created_at timestamptz not null default now(),
  primary key (day, user_id)
);
alter table public.day_answers enable row level security;
-- No policy and no grants: the only way to these rows is the function below, which hides what isn't yours to see yet.
revoke all on public.day_answers from public, anon, authenticated;

create function public.answer_question(p_day date, p_question text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  first public.day_answers;
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  if p_day <> (now() at time zone 'Asia/Manila')::date then raise exception 'That day is over'; end if;
  perform pg_advisory_xact_lock(7239);
  select * into first from public.day_answers a where a.day = p_day and a.user_id <> auth.uid();
  -- With both in, they have been read. Changing one now would change what the other person saw.
  if first.user_id is not null and exists (select 1 from public.day_answers a where a.day = p_day and a.user_id = auth.uid()) then
    raise exception 'Both are in';
  end if;
  -- Whoever answers first settles the question, in case one phone still has an older list.
  insert into public.day_answers (day, user_id, question, body)
  values (p_day, auth.uid(), coalesce(first.question, btrim(p_question)), btrim(p_body))
  on conflict (day, user_id) do update set body = excluded.body, created_at = now();
end;
$$;

-- Their words are left out until you have answered. That they answered is not a secret.
create function public.read_answers(p_from date, p_to date)
returns table (day date, user_id uuid, question text, body text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_gallery_member() then raise exception 'Invite required'; end if;
  return query
    select a.day, a.user_id, a.question,
      case when a.user_id = auth.uid() or exists (select 1 from public.day_answers mine where mine.day = a.day and mine.user_id = auth.uid()) then a.body end
    from public.day_answers a
    where a.day between p_from and p_to
    order by a.day desc, a.user_id
    limit 1000;
end;
$$;

revoke all on function public.answer_question(date, text, text), public.read_answers(date, date) from public, anon, authenticated;
grant execute on function public.answer_question(date, text, text), public.read_answers(date, date) to authenticated;
commit;
