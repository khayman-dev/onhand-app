-- Projects and Matching add-on: default sewing rules for size suggestions
-- and matching. From requirements Section 7B. Safe to run more than once:
-- existing rows are left alone.
--
-- Run after seed.sql (which adds the sewing collection type) and after the
-- add-on migration in migrations-projects/. Default rules have no user_id,
-- so every user sees them.

begin;

-- ---------------------------------------------------------------------------
-- Default sewing rules (ARCH-3). Values marked proposed in the requirements
-- are here so they can change without a code change.
-- ---------------------------------------------------------------------------
insert into public.rule_sets (collection_type_id, key, rules, user_id)
select c.id, r.key, r.rules::jsonb, null
from public.collection_types c
cross join (values
  ('size', '{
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
  }'),
  ('match', '{
    "description": "Rule-based matching (MATCH-1 to MATCH-8)",
    "multi_value": "one_shared_value_is_enough",
    "stretch_percent": "at_least_recommended",
    "weight_labels": ["light", "medium", "heavy"],
    "weight_label_vs_measured": "possible_match",
    "informational_only": ["color", "print"],
    "construction_by_fabric_type": {
      "woven": ["quilting", "muslin", "lawn", "voile", "poplin", "gauze", "double_gauze", "chambray", "denim", "twill", "canvas", "flannel", "chiffon", "satin", "corduroy", "tweed", "gabardine", "broadcloth", "batiste", "seersucker", "challis", "oxford", "sateen", "taffeta", "organza", "georgette", "charmeuse", "crepe_de_chine", "dupioni", "brocade", "eyelet", "suiting", "coating", "linen"],
      "knit": ["jersey", "ribbed", "french_terry", "interlock", "fleece", "ponte", "double_knit", "sweater_knit", "scuba", "tricot", "velour"]
    },
    "tolerances": {
      "fabric_amount": {"rule": "at_least_required"},
      "interfacing_amount": {"rule": "at_least_required"},
      "fabric_width": {"rule": "within", "amount": 2, "unit": "in"},
      "interfacing_width": {"rule": "within", "amount": 2, "unit": "in"},
      "button_diameter": {"rule": "within", "amount": 1, "unit": "mm"},
      "fabric_weight": {"rule": "within_percent", "percent": 10},
      "zipper_length": {"rule": "at_least_required"}
    }
  }')
) as r (key, rules)
where c.key = 'sewing'
on conflict on constraint rule_sets_unique do nothing;

commit;
