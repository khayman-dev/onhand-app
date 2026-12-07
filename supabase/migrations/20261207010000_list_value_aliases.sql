-- Other names for a list value, such as "Hips" for the measurement type Hip (core).
-- Architecture Section 3, decision 0015. Part of M3b.
--
-- When a pattern read finds a body measurement name, it matches the value's
-- label or one of these names exactly, ignoring case. Any other name is kept
-- as printed and listed to check, so "Seat" still never becomes Hip. The
-- names are data, so another craft or a fork can change them without code.
--
-- The starting names were chosen by the product owner on 2026-12-07, from
-- Closet Core and Helen's Closet charts. "Back-neck to waist" and "Back
-- waist length" stay as printed.

alter table public.list_values add column aliases text[] not null default '{}';

comment on column public.list_values.aliases is
  'Other names that mean this value, matched exactly ignoring case, such as Hips for Hip. Used when reading pattern charts.';

update public.list_values set aliases = array['Hips']
  where list_key = 'measurement_type' and value = 'hip' and user_id is null;
update public.list_values set aliases = array['Full bust', 'Full Bust/Chest']
  where list_key = 'measurement_type' and value = 'bust' and user_id is null;
update public.list_values set aliases = array['High Bust/Chest']
  where list_key = 'measurement_type' and value = 'high_bust' and user_id is null;
