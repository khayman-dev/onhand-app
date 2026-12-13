-- Projects and Matching add-on: no two people in an account with the same
-- name (product owner, 2026-12-13). Spaces at the ends and capitals don't
-- count, so "Kim" and " kim" are the same name.
--
-- The app checks this before saving. This rule also stops a second copy
-- from a double tap on Save.
--
-- If the account already has two people with the same name, this stops
-- with an error naming them. Delete or rename one, then run it again.
-- Safe to run more than once.

create unique index if not exists people_user_name_unique
  on public.people (user_id, lower(btrim(name)));
