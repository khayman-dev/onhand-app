-- The most common body measurements first (core, MEAS-2). Data only. Part
-- of M4.
--
-- High bust, Full bust, Waist, and Full hip lead the measurement type list,
-- since they're the ones most patterns use to choose a size (product owner,
-- 2026-12-13). The rest keep their order. seed.sql sets the same for new
-- projects. Safe to run more than once.

update public.list_values l
set sort_order = v.sort_order
from (values
  ('high_bust', 1),
  ('bust', 2),
  ('waist', 3),
  ('hip', 4),
  ('neck', 5),
  ('underbust', 6),
  ('chest', 7),
  ('high_hip', 8),
  ('thigh', 9),
  ('knee', 10),
  ('calf', 11),
  ('ankle', 12),
  ('bicep', 13),
  ('elbow', 14),
  ('wrist', 15),
  ('shoulder', 16),
  ('across_front_shoulders', 17),
  ('front_width', 18),
  ('cross_back_width', 19),
  ('front_bust_width', 20),
  ('back_bust_width', 21),
  ('apex_to_apex', 22),
  ('neck_to_shoulder', 23),
  ('shoulder_to_bust_point', 24),
  ('front_waist_length', 25),
  ('back_length', 26),
  ('hip_depth', 27),
  ('arm_length', 28),
  ('shoulder_to_elbow', 29),
  ('elbow_to_wrist', 30),
  ('crotch_depth', 31),
  ('crotch_length', 32),
  ('inseam', 33),
  ('outseam', 34),
  ('waist_to_knee', 35),
  ('waist_to_calf', 36),
  ('waist_to_ankle', 37),
  ('waist_to_floor', 38),
  ('height', 39)
) as v (value, sort_order)
where l.list_key = 'measurement_type' and l.value = v.value and l.user_id is null;
