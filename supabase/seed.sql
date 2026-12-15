-- Sewing: item types, attributes, and starting lists (core).
-- From requirements Section 6. Safe to run more than once: existing rows
-- are left alone.
--
-- Run after the core migrations. Starting values have no user_id, so every
-- user sees them. The sewing matching and size rules belong to the Projects
-- and Matching add-on and live in seed-projects.sql.

begin;

-- ---------------------------------------------------------------------------
-- Collection type
-- ---------------------------------------------------------------------------
insert into public.collection_types (key, label, kind, sort_order)
values ('sewing', 'Sewing', 'craft', 1)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Item types
-- ---------------------------------------------------------------------------
insert into public.item_types (collection_type_id, key, label, is_consumable, allowed_statuses, sort_order)
select c.id, t.key, t.label, t.is_consumable, t.allowed_statuses, t.sort_order
from public.collection_types c
cross join (values
  ('fabric',       'Fabric',       true,  array['wishlist','available','allocated','used','removed'], 1),
  ('pattern',      'Pattern',      false, array['wishlist','available','allocated','removed'],        2),
  ('interfacing',  'Interfacing',  true,  array['wishlist','available','allocated','used','removed'], 3),
  ('thread',       'Thread',       true,  array['wishlist','available','allocated','used','removed'], 4),
  ('zipper',       'Zipper',       true,  array['wishlist','available','allocated','used','removed'], 5),
  ('buttons',      'Buttons',      true,  array['wishlist','available','allocated','used','removed'], 6),
  ('other_notion', 'Other notion', true,  array['wishlist','available','allocated','used','removed'], 7)
) as t (key, label, is_consumable, allowed_statuses, sort_order)
where c.key = 'sewing'
on conflict (collection_type_id, key) do nothing;

-- ---------------------------------------------------------------------------
-- Attribute definitions
-- Columns: item type, key, label, data type, multi-value, list key,
-- allowed units, config, sort order.
-- ---------------------------------------------------------------------------
insert into public.attribute_definitions
  (item_type_id, key, label, data_type, is_multi_value, list_key, allowed_units, config, sort_order)
select it.id, a.key, a.label, a.data_type, a.is_multi_value, a.list_key, a.allowed_units, a.config::jsonb, a.sort_order
from public.item_types it
join public.collection_types c on c.id = it.collection_type_id and c.key = 'sewing'
join (values
  -- "title" in config: the attribute's place in an unnamed item's title,
  -- such as "Navy cotton lawn fabric" (migration 20261129000000_item_titles).

  -- Fabric
  ('fabric', 'fiber',          'Fiber',          'list',        true,  'fiber',              null::text[],                    '{"title": 2}', 1),
  ('fabric', 'construction',   'Construction',   'list',        false, 'fabric_construction', null,                           '{}', 2),
  ('fabric', 'fabric_type',    'Fabric type',    'list',        false, 'fabric_type',        null,                            '{"title": 3}', 3),
  ('fabric', 'color',          'Color',          'list',        true,  'color',              null,                            '{"title": 1}', 4),
  ('fabric', 'print',          'Print',          'list',        false, 'print',              null,                            '{}', 5),
  ('fabric', 'yardage',        'Yardage',        'measurement', false, null,                 array['yd','m','in','cm'],       '{}', 6),
  ('fabric', 'width',          'Width',          'measurement', false, null,                 array['in','cm'],                '{}', 7),
  ('fabric', 'stretch_percent','% stretch',      'number',      false, null,                 null,                            '{"min": 0}', 8),
  ('fabric', 'weight',         'Weight',         'measurement', false, 'fabric_weight',      array['oz','gsm'],
     '{"accepts_label": true, "note": "Either a label from the list or an amount in oz or gsm"}', 9),
  ('fabric', 'purchase_link',  'Purchase link',  'url',         false, null,                 null,                            '{}', 10),

  -- Pattern
  ('pattern', 'brand',                  'Brand',                     'text',       false, null,           null, '{"title": 1}', 1),
  ('pattern', 'pattern_name',           'Pattern name',              'text',       false, null,           null, '{"title": 3}', 2),
  ('pattern', 'pattern_number',         'Pattern number',            'text',       false, null,           null, '{"title": 2}', 3),
  ('pattern', 'format',                 'Format',                    'list',       false, 'pattern_format', null, '{}', 4),
  ('pattern', 'garment_type',           'Garment type',              'list',       true,  'garment_type', null, '{}', 5),
  ('pattern', 'garment_description',    'Other garment description', 'text',       true,  null,           null, '{}', 6),
  ('pattern', 'views',                  'Views',                     'structured', true,  null,           null,
     '{"shape": "view", "fields": ["label", "name"]}', 7),
  ('pattern', 'fabric_recommendations', 'Fabric recommendations',    'structured', true,  null,           null,
     '{"shape": "fabric_recommendation", "fields": ["fiber", "construction", "fabric_type", "stretch_percent", "weight", "view", "note"], "uses_attributes_of": "fabric"}', 8),
  ('pattern', 'yardage_chart',          'Yardage chart',             'structured', true,  null,           null,
     '{"shape": "yardage_entry", "fields": ["material", "size", "size_range", "view", "fabric_width", "nap", "amount", "unit", "original_text"]}', 9),
  ('pattern', 'body_measurement_chart', 'Body measurement chart',    'structured', true,  null,           null,
     '{"shape": "body_measurement_entry", "fields": ["size", "size_range", "measurement_type", "amount", "amount_min", "unit", "original_text"], "measurement_type_list": "measurement_type"}', 10),
  ('pattern', 'notions_required',       'Notions required',          'structured', true,  null,           null,
     '{"shape": "notion_requirement", "fields": ["notion_type", "quantity", "measurements", "view", "note"]}', 11),
  ('pattern', 'sizes',                  'Sizes',                     'text',       true,  null,           null, '{}', 12),
  ('pattern', 'pattern_link',           'Pattern link',              'url',        false, null,           null, '{}', 13),
  ('pattern', 'finished_measurements',  'Finished garment measurements', 'structured', true, null,         null,
     '{"shape": "finished_measurement_entry", "fields": ["size", "size_range", "view", "measurement", "amount", "amount_min", "unit", "original_text"]}', 14),

  -- Interfacing
  ('interfacing', 'application',  'Application',  'list',        false, 'interfacing_application',  null,                      '{"title": 2}', 1),
  ('interfacing', 'construction', 'Construction', 'list',        false, 'interfacing_construction', null,                      '{}', 2),
  ('interfacing', 'weight',       'Weight',       'list',        false, 'interfacing_weight',       null,                      '{"title": 1}', 3),
  ('interfacing', 'color',        'Color',        'list',        true,  'color',                    null,                      '{}', 4),
  ('interfacing', 'yardage',      'Yardage',      'measurement', false, null,                       array['yd','m','in','cm'], '{}', 5),
  ('interfacing', 'width',        'Width',        'measurement', false, null,                       array['in','cm'],          '{}', 6),

  -- Thread
  ('thread', 'color',  'Color',  'list',        true,  'color', null,                      '{"title": 1}', 1),
  ('thread', 'fiber',  'Fiber',  'list',        false, 'fiber', null,                      '{"title": 2}', 2),
  ('thread', 'length', 'Length', 'measurement', false, null,    array['yd','m'],           '{}', 3),

  -- Zipper
  ('zipper', 'color',       'Color',       'list',        true,  'color',           null,              '{"title": 1}', 1),
  ('zipper', 'material',    'Material',    'list',        false, 'zipper_material', null,              '{}', 2),
  ('zipper', 'zipper_type', 'Zipper type', 'list',        false, 'zipper_type',     null,              '{"title": 2}', 3),
  ('zipper', 'length',      'Length',      'measurement', false, null,              array['in','cm'],  '{}', 4),

  -- Buttons
  ('buttons', 'color',        'Color',           'list',        true,  'color',        null,                  '{"title": 1}', 1),
  ('buttons', 'quantity',     'Quantity',        'number',      false, null,           null,                  '{"min": 0, "integer": true}', 2),
  ('buttons', 'diameter',     'Diameter',        'measurement', false, null,           array['in','mm','cm'], '{}', 3),
  ('buttons', 'button_type',  'Button type',     'list',        false, 'button_type',  null,                  '{"title": 2}', 4),
  ('buttons', 'holes',        'Number of holes', 'list',        false, 'button_holes', null,                  '{}', 5),

  -- Other notion
  ('other_notion', 'notion_type',  'Notion type',  'list',        false, 'notion_type', null, '{"title": 2, "title_names_type": true}', 1),
  ('other_notion', 'color',        'Color',        'list',        true,  'color',       null, '{"title": 1}', 2),
  ('other_notion', 'quantity',     'Quantity',     'measurement', false, null,          null,
     '{"note": "A number, or an amount with a unit"}', 3),
  ('other_notion', 'measurements', 'Measurements', 'measurement', true,  null,          null, '{}', 4)
) as a (item_type_key, key, label, data_type, is_multi_value, list_key, allowed_units, config, sort_order)
  on a.item_type_key = it.key
on conflict (item_type_id, key) do nothing;

-- ---------------------------------------------------------------------------
-- Starting lists (STASH-3). Users can add their own values later.
-- collection_type_id null = shared across collection types (person
-- relationships and measurement types, ARCH-9).
-- ---------------------------------------------------------------------------
insert into public.list_values (list_key, collection_type_id, value, label, sort_order, user_id)
select v.list_key,
       case when v.shared then null else c.id end,
       v.value, v.label, v.sort_order, null
from public.collection_types c
cross join (values
  -- Fiber (fabric and thread)
  ('fiber', false, 'cotton',    'Cotton',    1),
  ('fiber', false, 'linen',     'Linen',     2),
  ('fiber', false, 'wool',      'Wool',      3),
  ('fiber', false, 'silk',      'Silk',      4),
  ('fiber', false, 'nylon',     'Nylon',     5),
  ('fiber', false, 'bamboo',    'Bamboo',    6),
  ('fiber', false, 'polyester', 'Polyester', 7),
  ('fiber', false, 'rayon',     'Rayon',     8),
  ('fiber', false, 'lyocell',   'Lyocell',   9),
  ('fiber', false, 'hemp',      'Hemp',      10),
  ('fiber', false, 'spandex',   'Spandex',   11),
  ('fiber', false, 'acrylic',   'Acrylic',   12),

  -- Fabric construction
  ('fabric_construction', false, 'woven', 'Woven', 1),
  ('fabric_construction', false, 'knit',  'Knit',  2),

  -- Fabric type
  ('fabric_type', false, 'quilting',     'Quilting',     1),
  ('fabric_type', false, 'muslin',       'Muslin',       2),
  ('fabric_type', false, 'lawn',         'Lawn',         3),
  ('fabric_type', false, 'voile',        'Voile',        4),
  ('fabric_type', false, 'poplin',       'Poplin',       5),
  ('fabric_type', false, 'jersey',       'Jersey',       6),
  ('fabric_type', false, 'ribbed',       'Ribbed',       7),
  ('fabric_type', false, 'gauze',        'Gauze',        8),
  ('fabric_type', false, 'double_gauze', 'Double gauze', 9),
  ('fabric_type', false, 'chambray',     'Chambray',     10),
  ('fabric_type', false, 'denim',        'Denim',        11),
  ('fabric_type', false, 'twill',        'Twill',        12),
  ('fabric_type', false, 'canvas',       'Canvas',       13),
  ('fabric_type', false, 'flannel',      'Flannel',      14),
  ('fabric_type', false, 'french_terry', 'French terry', 15),
  ('fabric_type', false, 'interlock',    'Interlock',    16),
  ('fabric_type', false, 'fleece',       'Fleece',       17),
  ('fabric_type', false, 'crepe',        'Crepe',        18),
  ('fabric_type', false, 'chiffon',      'Chiffon',      19),
  ('fabric_type', false, 'satin',        'Satin',        20),
  ('fabric_type', false, 'velvet',       'Velvet',       21),
  ('fabric_type', false, 'corduroy',     'Corduroy',     22),
  ('fabric_type', false, 'tweed',          'Tweed',          23),
  ('fabric_type', false, 'gabardine',      'Gabardine',      24),
  ('fabric_type', false, 'broadcloth',     'Broadcloth',     25),
  ('fabric_type', false, 'batiste',        'Batiste',        26),
  ('fabric_type', false, 'seersucker',     'Seersucker',     27),
  ('fabric_type', false, 'challis',        'Challis',        28),
  ('fabric_type', false, 'oxford',         'Oxford cloth',   29),
  ('fabric_type', false, 'sateen',         'Sateen',         30),
  ('fabric_type', false, 'taffeta',        'Taffeta',        31),
  ('fabric_type', false, 'organza',        'Organza',        32),
  ('fabric_type', false, 'georgette',      'Georgette',      33),
  ('fabric_type', false, 'charmeuse',      'Charmeuse',      34),
  ('fabric_type', false, 'crepe_de_chine', 'Crepe de chine', 35),
  ('fabric_type', false, 'dupioni',        'Dupioni',        36),
  ('fabric_type', false, 'brocade',        'Brocade',        37),
  ('fabric_type', false, 'eyelet',         'Eyelet',         38),
  ('fabric_type', false, 'suiting',        'Suiting',        39),
  ('fabric_type', false, 'coating',        'Coating',        40),
  ('fabric_type', false, 'ponte',          'Ponte',          41),
  ('fabric_type', false, 'double_knit',    'Double knit',    42),
  ('fabric_type', false, 'sweater_knit',   'Sweater knit',   43),
  ('fabric_type', false, 'scuba',          'Scuba',          44),
  ('fabric_type', false, 'tricot',         'Tricot',         45),
  ('fabric_type', false, 'velour',         'Velour',         46),
  ('fabric_type', false, 'lace',           'Lace',           47),
  ('fabric_type', false, 'tulle',          'Tulle',          48),
  ('fabric_type', false, 'jacquard',       'Jacquard',       49),
  ('fabric_type', false, 'boucle',         'Bouclé',         50),
  ('fabric_type', false, 'linen',          'Linen',          51),

  -- Color
  ('color', false, 'black',      'Black',      1),
  ('color', false, 'white',      'White',      2),
  ('color', false, 'cream',      'Cream',      3),
  ('color', false, 'gray',       'Gray',       4),
  ('color', false, 'beige',      'Beige',      5),
  ('color', false, 'brown',      'Brown',      6),
  ('color', false, 'red',        'Red',        7),
  ('color', false, 'pink',       'Pink',       8),
  ('color', false, 'orange',     'Orange',     9),
  ('color', false, 'yellow',     'Yellow',     10),
  ('color', false, 'green',      'Green',      11),
  ('color', false, 'blue',       'Blue',       12),
  ('color', false, 'navy',       'Navy',       13),
  ('color', false, 'purple',     'Purple',     14),
  ('color', false, 'multicolor', 'Multicolor', 15),

  -- Print
  ('print', false, 'solid',     'Solid',     1),
  ('print', false, 'floral',    'Floral',    2),
  ('print', false, 'stripe',    'Stripe',    3),
  ('print', false, 'plaid',     'Plaid',     4),
  ('print', false, 'gingham',   'Gingham',   5),
  ('print', false, 'polka_dot', 'Polka dot', 6),
  ('print', false, 'geometric', 'Geometric', 7),
  ('print', false, 'abstract',  'Abstract',  8),
  ('print', false, 'novelty',   'Novelty',   9),

  -- Fabric weight labels (the other choice is an amount in oz or gsm)
  ('fabric_weight', false, 'light',  'Light',  1),
  ('fabric_weight', false, 'medium', 'Medium', 2),
  ('fabric_weight', false, 'heavy',  'Heavy',  3),

  -- Pattern format
  ('pattern_format', false, 'pdf',   'PDF',   1),
  ('pattern_format', false, 'paper', 'Paper', 2),

  -- Garment type
  ('garment_type', false, 'top',      'Top',      1),
  ('garment_type', false, 'pants',    'Pants',    2),
  ('garment_type', false, 'skirt',    'Skirt',    3),
  ('garment_type', false, 'dress',    'Dress',    4),
  ('garment_type', false, 'coat',     'Coat',     5),
  ('garment_type', false, 'jacket',   'Jacket',   6),
  ('garment_type', false, 'shorts',   'Shorts',   7),
  ('garment_type', false, 'jumpsuit', 'Jumpsuit', 8),

  -- Interfacing
  ('interfacing_application', false, 'fusible', 'Fusible', 1),
  ('interfacing_application', false, 'sew_in',  'Sew-in',  2),
  ('interfacing_construction', false, 'woven',    'Woven',    1),
  ('interfacing_construction', false, 'knit',     'Knit',     2),
  ('interfacing_construction', false, 'nonwoven', 'Nonwoven', 3),
  ('interfacing_weight', false, 'light',  'Light',  1),
  ('interfacing_weight', false, 'medium', 'Medium', 2),
  ('interfacing_weight', false, 'heavy',  'Heavy',  3),
  ('interfacing_weight', false, 'other',  'Other',  4),

  -- Zipper
  ('zipper_material', false, 'metal',   'Metal',   1),
  ('zipper_material', false, 'plastic', 'Plastic', 2),
  ('zipper_type', false, 'standard',  'Standard',  1),
  ('zipper_type', false, 'invisible', 'Invisible', 2),
  ('zipper_type', false, 'jacket',    'Jacket',    3),

  -- Buttons
  ('button_type', false, 'plain', 'Plain', 1),
  ('button_type', false, 'shank', 'Shank', 2),
  ('button_holes', false, '1', 'One',  1),
  ('button_holes', false, '2', 'Two',  2),
  ('button_holes', false, '4', 'Four', 3),

  -- Other notion
  ('notion_type', false, 'hook_and_eye', 'Hook-and-eye closure', 1),
  ('notion_type', false, 'elastic',      'Elastic',              2),
  ('notion_type', false, 'other',        'Other',                3),

  -- Person relationship (shared across crafts)
  ('relationship', true, 'self',   'Self',   1),
  ('relationship', true, 'child',  'Child',  2),
  ('relationship', true, 'spouse', 'Spouse', 3),
  ('relationship', true, 'friend', 'Friend', 4),
  ('relationship', true, 'client', 'Client', 5),
  ('relationship', true, 'other',  'Other',  6),

  -- Measurement types (MEAS-2, shared across crafts). The most common first:
  -- the ones most patterns use to choose a size (product owner, 2026-12-13).
  ('measurement_type', true, 'high_bust',               'High bust',               1),
  ('measurement_type', true, 'bust',                    'Full bust',               2),
  ('measurement_type', true, 'waist',                   'Waist',                   3),
  ('measurement_type', true, 'hip',                     'Full hip',                4),
  ('measurement_type', true, 'neck',                    'Neck',                    5),
  ('measurement_type', true, 'underbust',               'Underbust',               6),
  ('measurement_type', true, 'chest',                   'Chest',                   7),
  ('measurement_type', true, 'high_hip',                'High hip',                8),
  ('measurement_type', true, 'thigh',                   'Thigh',                   9),
  ('measurement_type', true, 'knee',                    'Knee',                    10),
  ('measurement_type', true, 'calf',                    'Calf',                    11),
  ('measurement_type', true, 'ankle',                   'Ankle',                   12),
  ('measurement_type', true, 'bicep',                   'Bicep',                   13),
  ('measurement_type', true, 'elbow',                   'Elbow',                   14),
  ('measurement_type', true, 'wrist',                   'Wrist',                   15),
  ('measurement_type', true, 'shoulder',                'Shoulder width',          16),
  ('measurement_type', true, 'across_front_shoulders',  'Across front shoulders',  17),
  ('measurement_type', true, 'front_width',             'Front width',             18),
  ('measurement_type', true, 'cross_back_width',        'Cross back width',        19),
  ('measurement_type', true, 'front_bust_width',        'Front bust width',        20),
  ('measurement_type', true, 'back_bust_width',         'Back bust width',         21),
  ('measurement_type', true, 'apex_to_apex',            'Apex to apex',            22),
  ('measurement_type', true, 'neck_to_shoulder',        'Neck to shoulder',        23),
  ('measurement_type', true, 'shoulder_to_bust_point',  'Shoulder to bust point',  24),
  ('measurement_type', true, 'front_waist_length',      'Front waist length',      25),
  ('measurement_type', true, 'back_length',             'Back waist length',       26),
  ('measurement_type', true, 'hip_depth',               'Hip depth',               27),
  ('measurement_type', true, 'arm_length',              'Arm length',              28),
  ('measurement_type', true, 'shoulder_to_elbow',       'Shoulder to elbow',       29),
  ('measurement_type', true, 'elbow_to_wrist',          'Elbow to wrist',          30),
  ('measurement_type', true, 'crotch_depth',            'Crotch depth',            31),
  ('measurement_type', true, 'crotch_length',           'Crotch length',           32),
  ('measurement_type', true, 'inseam',                  'Inseam',                  33),
  ('measurement_type', true, 'outseam',                 'Outseam',                 34),
  ('measurement_type', true, 'waist_to_knee',           'Waist to knee',           35),
  ('measurement_type', true, 'waist_to_calf',           'Waist to calf',           36),
  ('measurement_type', true, 'waist_to_ankle',          'Waist to ankle',          37),
  ('measurement_type', true, 'waist_to_floor',          'Waist to floor',          38),
  ('measurement_type', true, 'height',                  'Height',                  39)
) as v (list_key, shared, value, label, sort_order)
where c.key = 'sewing'
on conflict on constraint list_values_unique do nothing;

-- Other names for measurement types, matched when reading pattern charts.
-- Only the measurements that pick a pattern size have them: bust, high bust,
-- waist, and hip (product owner, 2026-12-13). Fitting measurements match only
-- their exact label; any other name, such as "Seat", stays as printed.
update public.list_values set aliases = array['Bust', 'Bust girth', 'Full Bust/Chest']
  where list_key = 'measurement_type' and value = 'bust' and user_id is null;
update public.list_values set aliases = array['High bust girth', 'High Bust/Chest']
  where list_key = 'measurement_type' and value = 'high_bust' and user_id is null;
update public.list_values set aliases = array['Waist girth']
  where list_key = 'measurement_type' and value = 'waist' and user_id is null;
update public.list_values set aliases = array['Hip', 'Hips', 'Hip girth']
  where list_key = 'measurement_type' and value = 'hip' and user_id is null;

-- Other names for fabric types, matched when reading a pattern's fabric suggestions.
update public.list_values set aliases = array['Oxford']
  where list_key = 'fabric_type' and value = 'oxford' and user_id is null;
update public.list_values set aliases = array['Dupion']
  where list_key = 'fabric_type' and value = 'dupioni' and user_id is null;
update public.list_values set aliases = array['Ponte di Roma']
  where list_key = 'fabric_type' and value = 'ponte' and user_id is null;
update public.list_values set aliases = array['Boucle']
  where list_key = 'fabric_type' and value = 'boucle' and user_id is null;

-- How to take each body measurement, shown when recording one (MEAS-2).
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

commit;
