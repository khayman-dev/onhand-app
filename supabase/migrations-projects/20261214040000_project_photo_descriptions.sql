-- Projects and Matching add-on: an optional description for each project
-- photo, such as Inspiration or Finished garment (product owner,
-- 2026-12-14). A project's photos can be from before it's made or after,
-- so the photo needs its own words. Item photos don't: the item's name
-- describes them.
--
-- Blank isn't kept: no description is null. Safe to run more than once.

alter table public.project_photos
  add column if not exists description text;

alter table public.project_photos
  drop constraint if exists project_photos_description_valid;
alter table public.project_photos
  add constraint project_photos_description_valid
  check (description is null or (btrim(description) <> '' and length(description) <= 200));

comment on column public.project_photos.description is
  'Optional words for the photo, such as Inspiration or Finished garment.';
