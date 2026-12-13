-- Projects and Matching add-on: the people you sew for, and their dated
-- body measurements. Architecture Section 3, "Projects and Matching add-on".
-- First part of M4 People and sizes.
--
-- A new measurement adds a row, so earlier ones are kept as history. The
-- latest of each type is the person's current measurement (MEAS-3), shown by
-- the current_measurements view. Measurement types come from the core
-- measurement_type list, shared or the user's own (MEAS-2).
--
-- People and measurements are private to the account that entered them
-- (DATA-4), and the AI layer never reads these tables (DATA-3).
--
-- Run after the core migrations up to 20261213000000. Needs
-- public.set_updated_at() from 20261128060000_items_and_photos.sql.
--
-- Covers MEAS-1 to MEAS-3, ARCH-5, ARCH-9, DATA-3, DATA-4.

-- ---------------------------------------------------------------------------
-- people: someone the user sews for, themselves included (MEAS-1). Shared
-- across crafts, so there's no craft column (ARCH-9).
-- ---------------------------------------------------------------------------
create table public.people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  -- How the user describes them, such as "Me" or "Daughter". Free text.
  relationship text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint people_name_not_blank check (btrim(name) <> ''),
  -- Lets measurement records check that the person is the same user's.
  constraint people_id_user_unique unique (id, user_id)
);

create index people_user_id_idx on public.people (user_id);

comment on table public.people is
  'Projects add-on. People the user sews for (MEAS-1). Private to the account (DATA-4); never sent to an AI provider (DATA-3).';

create trigger people_set_updated_at
  before update on public.people
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- measurement_records: one dated body measurement per row (MEAS-2, MEAS-3).
-- Stored as amount, unit, and the text the user entered (UNIT-1). A range
-- such as "84-88 cm" keeps its low end in amount_min.
-- ---------------------------------------------------------------------------
create table public.measurement_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person_id uuid not null,
  -- A value from the measurement_type list, such as "bust", or the user's own.
  measurement_type text not null,
  amount numeric not null,
  amount_min numeric,
  unit text not null,
  original_text text not null,
  -- The day it was measured. The latest date of each type is current.
  measured_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (person_id, user_id) references public.people (id, user_id) on delete cascade,
  constraint measurement_records_type_not_blank check (btrim(measurement_type) <> ''),
  constraint measurement_records_unit_valid check (unit in ('in', 'cm', 'mm', 'm')),
  constraint measurement_records_amount_positive check (amount > 0),
  constraint measurement_records_range_valid check (amount_min is null or (amount_min > 0 and amount_min <= amount))
);

create index measurement_records_user_id_idx on public.measurement_records (user_id);
create index measurement_records_person_type_idx
  on public.measurement_records (person_id, measurement_type, measured_on desc, created_at desc);

comment on table public.measurement_records is
  'Projects add-on. Dated body measurements; new values add rows, keeping history (MEAS-3). Private (DATA-4); never sent to an AI provider (DATA-3).';

create trigger measurement_records_set_updated_at
  before update on public.measurement_records
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- current_measurements: each person's latest record of each type (MEAS-3).
-- The latest measured_on wins; on the same day, the one entered last.
-- security_invoker makes the view use the reader's row-level security.
-- ---------------------------------------------------------------------------
create view public.current_measurements
  with (security_invoker = true)
as
select distinct on (person_id, measurement_type) *
from public.measurement_records
order by person_id, measurement_type, measured_on desc, created_at desc;

comment on view public.current_measurements is
  'Projects add-on. Each person''s most recent measurement of each type (MEAS-3).';

-- ---------------------------------------------------------------------------
-- Row-level security (ARCH-5, DATA-4). Users see and change only their own.
-- ---------------------------------------------------------------------------
alter table public.people enable row level security;
alter table public.measurement_records enable row level security;

create policy "Read own people" on public.people for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Add own people" on public.people for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Change own people" on public.people for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Delete own people" on public.people for delete to authenticated
  using (user_id = (select auth.uid()));

-- The foreign key keeps each record on one of the same user's people.
create policy "Read own measurements" on public.measurement_records for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Add own measurements" on public.measurement_records for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Change own measurements" on public.measurement_records for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Delete own measurements" on public.measurement_records for delete to authenticated
  using (user_id = (select auth.uid()));

-- Signed-out visitors (anon) get nothing.
grant select, insert, update, delete on public.people, public.measurement_records to authenticated;
grant select on public.current_measurements to authenticated;
