begin;

create table public.gallery_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.gallery_members enable row level security;
revoke all on public.gallery_members from public, anon, authenticated;

create function public.is_gallery_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.gallery_members where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_gallery_member() from public, anon, authenticated;
grant execute on function public.is_gallery_member() to authenticated;

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  date date not null,
  place text not null default '' check (char_length(place) <= 120),
  note text not null default '' check (char_length(note) <= 1200),
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now(),
  check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null
      and latitude between -90 and 90 and longitude between -180 and 180)
  )
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id),
  original_path text not null unique,
  preview_path text unique,
  filename text not null check (char_length(filename) between 1 and 255),
  created_at timestamptz not null default now(),
  check (split_part(original_path, '/', 1) = uploaded_by::text),
  check (preview_path is null or split_part(preview_path, '/', 1) = uploaded_by::text)
);
create index photos_memory_id_idx on public.photos (memory_id);

alter table public.memories enable row level security;
alter table public.photos enable row level security;
revoke all on public.memories, public.photos from public, anon, authenticated;
grant select, insert on public.memories, public.photos to authenticated;
grant update (title, date, place, note, latitude, longitude) on public.memories to authenticated;

create policy "Members read shared dates" on public.memories
for select to authenticated using ((select public.is_gallery_member()));
create policy "Members add their dates" on public.memories
for insert to authenticated with check (
  (select public.is_gallery_member()) and created_by = (select auth.uid())
);
create policy "Members edit shared dates" on public.memories
for update to authenticated using ((select public.is_gallery_member()))
with check ((select public.is_gallery_member()));

create policy "Members read shared photo records" on public.photos
for select to authenticated using ((select public.is_gallery_member()));
create policy "Members add their photo records" on public.photos
for insert to authenticated with check (
  (select public.is_gallery_member()) and uploaded_by = (select auth.uid())
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('date-photos', 'date-photos', false, 50000000, array[
  'image/jpeg','image/png','image/webp','image/gif','image/avif','image/heic','image/heif'
]);

create policy "Members read shared photo files" on storage.objects
for select to authenticated using (
  bucket_id = 'date-photos' and (select public.is_gallery_member())
);
create policy "Members upload in their folder" on storage.objects
for insert to authenticated with check (
  bucket_id = 'date-photos'
  and (select public.is_gallery_member())
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy "Members can clean up their uploads" on storage.objects
for delete to authenticated using (
  bucket_id = 'date-photos'
  and (select public.is_gallery_member())
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

commit;
