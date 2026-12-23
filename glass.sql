-- Run once after room.sql. See-through widgets: each of the four colors can also be a little or very see-through.
begin;
alter table public.widget_looks
  drop constraint if exists widget_looks_ground_check,
  add constraint widget_looks_ground_check check (ground ~ '^(dark|paper|theirs|mine)(-glass|-clear)?$');
commit;
