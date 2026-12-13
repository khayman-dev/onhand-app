-- Projects and Matching add-on: which measurements pick a size, by garment
-- type (product owner, 2026-12-13). Data only.
--
-- - Tops, coats, and jackets are picked by bust. Pants, skirts, and shorts
--   by full hip. Dresses by bust and hip: when they fit different sizes,
--   both are selected.
-- - High bust counts with bust only when the pattern's chart lists it.
-- - Waist is easy to adjust, so it's shown as a fitting note with the size
--   it fits, and never changes the size. So is hip on a top, coat, or jacket.
-- - A garment type the rules don't list, such as a jumpsuit, is picked by
--   bust, or by hip when the chart has no bust. The rest are fitting notes.
--
-- Replaces the default sewing size rules (user_id null) with the same rules
-- as seed-projects.sql. Safe to run more than once. Users' own changes to
-- the rules, if any, are left alone.

update public.rule_sets r
set rules = '{
  "description": "Size suggestions (SIZE-1 to SIZE-4)",
  "fits_when": "person_measurement_at_or_below_chart_value",
  "tolerance": {"amount": 0.25, "unit": "in"},
  "between_sizes": "suggest_larger_and_show_both",
  "measurements_by_garment_type": {
    "top": ["bust"],
    "coat": ["bust"],
    "jacket": ["bust"],
    "dress": ["bust", "hip"],
    "pants": ["hip"],
    "skirt": ["hip"],
    "shorts": ["hip"]
  },
  "fitting_by_garment_type": {
    "top": ["waist", "hip"],
    "coat": ["waist", "hip"],
    "jacket": ["waist", "hip"],
    "dress": ["waist"],
    "pants": ["waist"],
    "skirt": ["waist"],
    "shorts": ["waist"]
  },
  "other_garment_types": ["bust", "hip", "waist"],
  "also_when_listed": {"bust": ["high_bust"]},
  "shown_order": ["high_bust", "bust", "waist", "hip"]
}'::jsonb,
    updated_at = now()
from public.collection_types c
where r.collection_type_id = c.id
  and c.key = 'sewing'
  and r.key = 'size'
  and r.user_id is null;
