-- Pattern charts: size range labels (requirements Section 6, decision 0018).
-- Part of M3b.
--
-- Some charts hold two size ranges that share sizes, such as Seamwork's
-- 00-16 and 12-30, or a B cup and a D cup range. In those charts, each
-- yardage, body measurement, and finished measurement entry keeps its range
-- label as printed in "size_range". Charts with one range have no label
-- (product owner, 2026-12-07).
--
-- Charts live in the pattern's attributes (JSONB), so this only updates the
-- documented field lists. No item data changes. seed.sql sets the same for
-- new projects. Safe to run more than once.

update public.attribute_definitions d
set config = jsonb_set(
  d.config,
  '{fields}',
  case d.key
    when 'yardage_chart' then
      '["material", "size", "size_range", "view", "fabric_width", "nap", "amount", "unit", "original_text"]'::jsonb
    when 'body_measurement_chart' then
      '["size", "size_range", "measurement_type", "amount", "amount_min", "unit", "original_text"]'::jsonb
    else
      '["size", "size_range", "view", "measurement", "amount", "amount_min", "unit", "original_text"]'::jsonb
  end
)
from public.item_types it
join public.collection_types c on c.id = it.collection_type_id and c.key = 'sewing'
where d.item_type_id = it.id
  and it.key = 'pattern'
  and d.key in ('yardage_chart', 'body_measurement_chart', 'finished_measurements');
