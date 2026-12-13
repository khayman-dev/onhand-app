-- How to take each body measurement (core, MEAS-2). Part of M4.
--
-- A short description for any list value, shown with it where it helps,
-- starting with how to take each measurement type, for when a person's
-- measurements are recorded. Written from the product owner's measurement
-- sheets (2026-12-13). Users' own values can have one too.
--
-- The column is generic, so another craft or list can use it. seed.sql sets
-- the same text for new projects. Safe to run more than once.

alter table public.list_values add column if not exists description text;

comment on column public.list_values.description is
  'A short description of the value, such as how to take a body measurement. Shown with the value where it helps.';

update public.list_values l
set description = v.description
from (values
  ('neck', 'Around the base of the neck, where a collar sits.'),
  ('high_bust', 'Around the body above the bust, high under the arms. The tape won''t be level: it sits higher at the back.'),
  ('bust', 'Around the fullest part of the bust, across the bust points, with the tape level.'),
  ('underbust', 'Around the ribcage just under the bust, with the tape level.'),
  ('chest', 'Around the fullest part of the chest, under the arms, with the tape level.'),
  ('waist', 'Around the narrowest part of the waist. Tie a thin elastic or cord there first to find the waistline.'),
  ('high_hip', 'Around the body about 3 to 3½ in (8 cm) below the waist, at the fullest part of the tummy. Also called abdominal extension.'),
  ('hip', 'Around the fullest part of the hips and seat, usually 7 to 9 in (18 to 23 cm) below the waist, with the tape level.'),
  ('thigh', 'Around the fullest part of the upper leg.'),
  ('knee', 'Around the knee.'),
  ('calf', 'Around the fullest part of the calf.'),
  ('ankle', 'Around the ankle, just above the ankle bone.'),
  ('bicep', 'Around the fullest part of the upper arm, about 1 in (2.5 cm) below the armpit.'),
  ('elbow', 'Around the elbow, with the arm slightly bent.'),
  ('wrist', 'Around the wrist, over the wrist bone.'),
  ('shoulder', 'Across the back from one shoulder point to the other. The shoulder point is the bony tip at the end of the shoulder.'),
  ('across_front_shoulders', 'Across the front from one shoulder point to the other.'),
  ('front_width', 'Across the chest from one arm crease to the other, about 3 in (7.5 cm) below the base of the front neck.'),
  ('cross_back_width', 'Across the upper back from one arm crease to the other, about 4 to 5 in (10 to 13 cm) below the bone at the base of the neck.'),
  ('front_bust_width', 'Across the front at the fullest part of the bust, from side seam to side seam.'),
  ('back_bust_width', 'Across the back at bust level, from side seam to side seam.'),
  ('apex_to_apex', 'Straight across from one bust point to the other, with the tape level.'),
  ('neck_to_shoulder', 'Along the top of the shoulder, from the side of the neck to the shoulder point. Often about 4½ in (11.5 cm).'),
  ('shoulder_to_bust_point', 'From the middle of the shoulder, at the neck side, straight down to the bust point.'),
  ('front_waist_length', 'From the shoulder at the neck side, over the bust point, down to the waistline.'),
  ('back_length', 'Down the center back from the bone at the base of the neck to the waistline, with the tape straight up and down.'),
  ('hip_depth', 'Down the side from the waistline to the fullest part of the hip.'),
  ('arm_length', 'From the shoulder point, over the elbow, to the wrist bone, with the arm slightly bent.'),
  ('shoulder_to_elbow', 'From the shoulder point to the elbow, with the arm bent.'),
  ('elbow_to_wrist', 'From the elbow to the wrist bone, with the arm bent.'),
  ('crotch_depth', 'Sitting straight on a flat chair, from the waistline at the side, over the hip, straight down to the seat. Also called rise.'),
  ('crotch_length', 'From the waistline at center front, between the legs, to the waistline at center back.'),
  ('inseam', 'Down the inside of the leg, from the crotch to the floor or to where pants should end.'),
  ('outseam', 'Down the outside of the leg, from the waistline to the floor or to where pants should end.'),
  ('waist_to_knee', 'Down the side from the waistline to the middle of the knee.'),
  ('waist_to_calf', 'Down the side from the waistline to the fullest part of the calf.'),
  ('waist_to_ankle', 'Down the side from the waistline to the ankle bone.'),
  ('waist_to_floor', 'Down the side from the waistline to the floor, standing straight without shoes.'),
  ('height', 'Standing straight without shoes, from the top of the head to the floor.')
) as v (value, description)
where l.list_key = 'measurement_type' and l.value = v.value and l.user_id is null;
