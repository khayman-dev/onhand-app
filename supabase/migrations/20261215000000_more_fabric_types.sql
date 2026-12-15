-- More fabric types for the starting list (core, STASH-3). Data only
-- (product owner, 2026-12-15).
--
-- Pattern sleeves often suggest fabrics the first list didn't have, such as
-- tweed or ponte, so a pattern for tweed couldn't be matched. Linen is
-- both a fiber and a fabric type. These are the
-- common ones. Users can still add their own. seed.sql has the same values
-- for new projects. Safe to run more than once: values already there are
-- left alone.
--
-- If you've already added one of these yourself, such as Tweed, both will
-- show. Your own value keeps working, and items saved with it keep it.

insert into public.list_values (list_key, collection_type_id, value, label, sort_order, user_id)
select 'fabric_type', c.id, v.value, v.label, v.sort_order, null
from public.collection_types c
cross join (values
  ('tweed',            'Tweed',             23),
  ('gabardine',        'Gabardine',         24),
  ('broadcloth',       'Broadcloth',        25),
  ('batiste',          'Batiste',           26),
  ('seersucker',       'Seersucker',        27),
  ('challis',          'Challis',           28),
  ('oxford',           'Oxford cloth',      29),
  ('sateen',           'Sateen',            30),
  ('taffeta',          'Taffeta',           31),
  ('organza',          'Organza',           32),
  ('georgette',        'Georgette',         33),
  ('charmeuse',        'Charmeuse',         34),
  ('crepe_de_chine',   'Crepe de chine',    35),
  ('dupioni',          'Dupioni',           36),
  ('brocade',          'Brocade',           37),
  ('eyelet',           'Eyelet',            38),
  ('suiting',          'Suiting',           39),
  ('coating',          'Coating',           40),
  ('ponte',            'Ponte',             41),
  ('double_knit',      'Double knit',       42),
  ('sweater_knit',     'Sweater knit',      43),
  ('scuba',            'Scuba',             44),
  ('tricot',           'Tricot',            45),
  ('velour',           'Velour',            46),
  ('lace',             'Lace',              47),
  ('tulle',            'Tulle',             48),
  ('jacquard',         'Jacquard',          49),
  ('boucle',           'Bouclé',            50),
  ('linen',            'Linen',             51)
) as v (value, label, sort_order)
where c.key = 'sewing'
on conflict on constraint list_values_unique do nothing;

-- Other names, matched when reading a pattern's fabric suggestions.
update public.list_values set aliases = array['Oxford']
  where list_key = 'fabric_type' and value = 'oxford' and user_id is null;
update public.list_values set aliases = array['Dupion']
  where list_key = 'fabric_type' and value = 'dupioni' and user_id is null;
update public.list_values set aliases = array['Ponte di Roma']
  where list_key = 'fabric_type' and value = 'ponte' and user_id is null;
update public.list_values set aliases = array['Boucle']
  where list_key = 'fabric_type' and value = 'boucle' and user_id is null;
