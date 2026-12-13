-- A fuller list of body measurement types (core, MEAS-2). Data only. Part of
-- M4, before people's measurements are recorded.
--
-- The list comes from the product owner's own measurement sheets
-- (2026-12-13): 39 types, grouped as around the body, across the body,
-- torso, arm, and leg lengths, and height. Users can still add their own.
--
-- Bust is now labelled Full bust, and Hip is Full hip. Back length is Back
-- waist length, and Shoulder is Shoulder width. Stored codes don't change, so
-- saved pattern charts keep their values.
--
-- Pattern charts: other names (aliases) are given only to the measurements
-- that pick a pattern size, which are bust, high bust, waist, and hip
-- (product owner, 2026-12-13). Fitting measurements match a chart only when
-- the chart prints their exact name. Any other name, such as "Seat", stays as
-- printed. seed.sql sets the same for new projects. Safe to run more than once.

insert into public.list_values (list_key, collection_type_id, value, label, sort_order, user_id)
select 'measurement_type', null, v.value, v.label, v.sort_order, null
from (values
  ('high_hip',               'High hip',               7),
  ('knee',                   'Knee',                   10),
  ('calf',                   'Calf',                   11),
  ('ankle',                  'Ankle',                  12),
  ('bicep',                  'Bicep',                  13),
  ('elbow',                  'Elbow',                  14),
  ('wrist',                  'Wrist',                  15),
  ('across_front_shoulders', 'Across front shoulders', 17),
  ('front_width',            'Front width',            18),
  ('cross_back_width',       'Cross back width',       19),
  ('front_bust_width',       'Front bust width',       20),
  ('back_bust_width',        'Back bust width',        21),
  ('apex_to_apex',           'Apex to apex',           22),
  ('neck_to_shoulder',       'Neck to shoulder',       23),
  ('shoulder_to_bust_point', 'Shoulder to bust point', 24),
  ('front_waist_length',     'Front waist length',     25),
  ('hip_depth',              'Hip depth',              27),
  ('shoulder_to_elbow',      'Shoulder to elbow',      29),
  ('elbow_to_wrist',         'Elbow to wrist',         30),
  ('crotch_depth',           'Crotch depth',           31),
  ('crotch_length',          'Crotch length',          32),
  ('outseam',                'Outseam',                34),
  ('waist_to_knee',          'Waist to knee',          35),
  ('waist_to_calf',          'Waist to calf',          36),
  ('waist_to_ankle',         'Waist to ankle',         37),
  ('waist_to_floor',         'Waist to floor',         38)
) as v (value, label, sort_order)
on conflict on constraint list_values_unique do nothing;

-- The starting types: new labels and places in the list.
update public.list_values l
set label = v.label, sort_order = v.sort_order
from (values
  ('neck',        'Neck',              1),
  ('high_bust',   'High bust',         2),
  ('bust',        'Full bust',         3),
  ('underbust',   'Underbust',         4),
  ('chest',       'Chest',             5),
  ('waist',       'Waist',             6),
  ('hip',         'Full hip',          8),
  ('thigh',       'Thigh',             9),
  ('shoulder',    'Shoulder width',    16),
  ('back_length', 'Back waist length', 26),
  ('arm_length',  'Arm length',        28),
  ('inseam',      'Inseam',            33),
  ('height',      'Height',            39)
) as v (value, label, sort_order)
where l.list_key = 'measurement_type' and l.value = v.value and l.user_id is null;

-- Other names on pattern charts, for the size measurements only.
update public.list_values l
set aliases = v.aliases
from (values
  ('bust',      array['Bust', 'Bust girth', 'Full Bust/Chest']),
  ('high_bust', array['High bust girth', 'High Bust/Chest']),
  ('waist',     array['Waist girth']),
  ('hip',       array['Hip', 'Hips', 'Hip girth'])
) as v (value, aliases)
where l.list_key = 'measurement_type' and l.value = v.value and l.user_id is null;
