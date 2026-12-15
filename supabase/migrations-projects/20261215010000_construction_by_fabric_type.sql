-- Projects and Matching add-on: the construction each fabric type implies,
-- for matching a fabric whose construction is blank (product owner,
-- 2026-12-15: poplin is a woven, so it doesn't fit a pattern for knits).
-- Data only.
--
-- Crepe, velvet, lace, tulle, jacquard, and boucle aren't listed, since they
-- come as wovens and knits, or are neither. Run after
-- 20261215000000_more_fabric_types.sql, which adds the newer types.
--
-- Adds `construction_by_fabric_type` to the default sewing match rules
-- (user_id null), as in seed-projects.sql. The rest of the rules are kept.
-- Safe to run more than once. Users' own changes to the rules, if any, are
-- left alone.

update public.rule_sets r
set rules = r.rules || '{
  "construction_by_fabric_type": {
    "woven": ["quilting", "muslin", "lawn", "voile", "poplin", "gauze", "double_gauze", "chambray", "denim", "twill", "canvas", "flannel", "chiffon", "satin", "corduroy", "tweed", "gabardine", "broadcloth", "batiste", "seersucker", "challis", "oxford", "sateen", "taffeta", "organza", "georgette", "charmeuse", "crepe_de_chine", "dupioni", "brocade", "eyelet", "suiting", "coating", "linen"],
    "knit": ["jersey", "ribbed", "french_terry", "interlock", "fleece", "ponte", "double_knit", "sweater_knit", "scuba", "tricot", "velour"]
  }
}'::jsonb,
    updated_at = now()
from public.collection_types c
where r.collection_type_id = c.id
  and c.key = 'sewing'
  and r.key = 'match'
  and r.user_id is null;
