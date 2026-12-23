-- Run once after avatars.sql. Looks now hold separate clothes, so they may be a little longer. Still plain part names only.
begin;
create or replace function public.is_look(p_look jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p_look is null or (
    jsonb_typeof(p_look) = 'object' and length(p_look::text) <= 4000
    and (select count(*) from jsonb_object_keys(case when jsonb_typeof(p_look) = 'object' then p_look else '{}' end)) <= 120
    and not exists (
      select 1 from jsonb_each(case when jsonb_typeof(p_look) = 'object' then p_look else '{}' end) as part
      where part.key !~ '^[A-Za-z0-9]{1,20}$' or jsonb_typeof(part.value) <> 'string'
        or (part.value #>> '{}') !~ '^[A-Za-z0-9]{1,20}$'
    )
  );
$$;
commit;
