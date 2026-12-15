-- Projects and Matching add-on: the construction each fabric type implies,
-- for matching a fabric whose construction is blank (product owner,
-- 2026-12-15: poplin is a woven, so it doesn't fit a pattern for knits).
-- Data only.
--
-- Crepe and velvet aren't listed, since both come as wovens and knits.
--
-- Adds `construction_by_fabric_type` to the default sewing match rules
-- (user_id null), as in seed-projects.sql. The rest of the rules are kept.
-- Safe to run more than once. Users' own changes to the rules, if any, are
-- left alone.

update public.rule_sets r
set rules = r.rules || '{
  "construction_by_fabric_type": {
    "woven": ["quilting", "muslin", "lawn", "voile", "poplin", "gauze", "double_gauze", "chambray", "denim", "twill", "canvas", "flannel", "chiffon", "satin", "corduroy"],
    "knit": ["jersey", "ribbed", "french_terry", "interlock", "fleece"]
  }
}'::jsonb,
    updated_at = now()
from public.collection_types c
where r.collection_type_id = c.id
  and c.key = 'sewing'
  and r.key = 'match'
  and r.user_id is null;
