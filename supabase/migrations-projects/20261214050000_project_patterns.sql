-- Projects and Matching add-on: a pattern in a project, with the person
-- it's for, a copy of their measurements, and the sizes and views chosen
-- for that project. Architecture Section 3, "project_patterns". Second part
-- of M5 Projects and matching.
--
-- Each pattern in a project can be for a person (PROJ-13). Choosing one
-- copies their current measurements, with their dates, into the project as
-- a snapshot (PROJ-14). The snapshot stays as it is when the person's
-- measurements change, unless the user updates it, and can be edited for
-- this project alone (PROJ-15). The sizes and views chosen belong to the
-- project, so the same pattern can use different sizes in different
-- projects (PROJ-12).
--
-- Snapshot rows are stored like measurement records: amount, unit, and the
-- text the user entered (UNIT-1). They're private to the account (DATA-4),
-- and the AI layer never reads them (DATA-3).
--
-- Run after 20261214040000_project_photo_descriptions.sql. Needs Postgres 15
-- or later, for "on delete set null (person_id)".
--
-- Covers PROJ-12 to PROJ-15, ARCH-5, DATA-3, DATA-4.

-- Lets a project pattern check that the project item is the same user's.
alter table public.project_items
  add constraint project_items_id_user_unique unique (id, user_id);

-- ---------------------------------------------------------------------------
-- project_patterns: one row for each pattern in a project that has a
-- person, sizes, or views chosen. A pattern with nothing chosen has no row.
-- ---------------------------------------------------------------------------
create table public.project_patterns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The pattern's row in project_items. Removing the pattern from the
  -- project removes this too.
  project_item_id uuid not null,
  -- Who it's for (PROJ-13). Deleting the person keeps the snapshot.
  person_id uuid,
  -- When the snapshot was copied from the person's current measurements.
  snapshot_taken_at timestamptz,
  -- The sizes chosen, in groups: [{"garments": [..] or null, "range": ".." or
  -- null, "sizes": [..]}]. Garments are set on patterns whose garments are
  -- sized differently, such as a jacket by bust and pants by hip (PROJ-12).
  sizes jsonb not null default '[]'::jsonb,
  -- The views chosen, by label, such as "View A". None means every view.
  views text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_item_id, user_id) references public.project_items (id, user_id) on delete cascade,
  foreign key (person_id, user_id) references public.people (id, user_id) on delete set null (person_id),
  constraint project_patterns_item_once unique (project_item_id),
  constraint project_patterns_sizes_array check (jsonb_typeof(sizes) = 'array'),
  -- Lets snapshot rows check that the project pattern is the same user's.
  constraint project_patterns_id_user_unique unique (id, user_id)
);

create index project_patterns_user_id_idx on public.project_patterns (user_id);
create index project_patterns_person_idx on public.project_patterns (person_id);

comment on table public.project_patterns is
  'Projects add-on. A pattern in a project: the person, the sizes and views chosen, and when the measurement snapshot was taken (PROJ-12 to PROJ-15).';

create trigger project_patterns_set_updated_at
  before update on public.project_patterns
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- project_measurements: the measurement snapshot, one row per measurement
-- type (PROJ-14, PROJ-15). Copied from the person's current measurements,
-- with their dates. An edit for this project alone sets edited_at.
-- ---------------------------------------------------------------------------
create table public.project_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_pattern_id uuid not null,
  -- A value from the measurement_type list, such as "bust".
  measurement_type text not null,
  amount numeric not null,
  amount_min numeric,
  unit text not null,
  original_text text not null,
  -- The day it was measured, copied from the person's record.
  measured_on date,
  -- Set when the user changed it for this project alone.
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_pattern_id, user_id) references public.project_patterns (id, user_id) on delete cascade,
  constraint project_measurements_type_once unique (project_pattern_id, measurement_type),
  constraint project_measurements_type_not_blank check (btrim(measurement_type) <> ''),
  constraint project_measurements_unit_valid check (unit in ('in', 'cm', 'mm', 'm')),
  constraint project_measurements_amount_positive check (amount > 0),
  constraint project_measurements_range_valid check (amount_min is null or (amount_min > 0 and amount_min <= amount))
);

create index project_measurements_user_id_idx on public.project_measurements (user_id);

comment on table public.project_measurements is
  'Projects add-on. A project pattern''s measurement snapshot (PROJ-14, PROJ-15). Private to the account (DATA-4); never sent to an AI provider (DATA-3).';

create trigger project_measurements_set_updated_at
  before update on public.project_measurements
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security (ARCH-5, DATA-4). Users see and change only their own.
-- The foreign keys keep rows on one of the same user's project items,
-- people, and project patterns.
-- ---------------------------------------------------------------------------
alter table public.project_patterns enable row level security;
alter table public.project_measurements enable row level security;

create policy "Read own project patterns" on public.project_patterns for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Add own project patterns" on public.project_patterns for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Change own project patterns" on public.project_patterns for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Delete own project patterns" on public.project_patterns for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Read own project measurements" on public.project_measurements for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Add own project measurements" on public.project_measurements for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Change own project measurements" on public.project_measurements for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Delete own project measurements" on public.project_measurements for delete to authenticated
  using (user_id = (select auth.uid()));

-- Signed-out visitors (anon) get nothing.
grant select, insert, update, delete on public.project_patterns, public.project_measurements to authenticated;
