-- Projects and Matching add-on: size rules for high bust and for garment
-- types the rules don't list (product owner, 2026-12-13). Data only.
--
-- - High bust is compared along with bust only when the pattern's body
--   measurement chart lists it. Most charts give bust alone.
-- - A garment type the rules don't list, such as coat or jumpsuit, is sized
--   by the sizing measurements its chart gives: high bust, bust, waist, hip.
--   Fitting measurements, such as back waist length, never pick a size.
--
-- Updates the default sewing size rules only (user_id null). Safe to run
-- more than once. On a new project, seed-projects.sql adds the same rules.

update public.rule_sets r
set rules = r.rules || '{
      "also_when_listed": {"bust": ["high_bust"]},
      "sizing_measurements": ["high_bust", "bust", "waist", "hip"]
    }'::jsonb,
    updated_at = now()
from public.collection_types c
where r.collection_type_id = c.id
  and c.key = 'sewing'
  and r.key = 'size'
  and r.user_id is null;
