-- Projects and Matching add-on: projects, the items in them, and their
-- photos. Architecture Section 3, "Projects and Matching add-on". First part
-- of M5 Projects and matching.
--
-- A project has a name, status, notes, and photos (PROJ-1, PROJ-2). It holds
-- any number of stash items, such as candidate patterns and fabrics (PROJ-3),
-- and planned items not yet in the stash, by name (PROJ-4). An item's role,
-- such as lining, has a column now and a screen later (PROJ-5, P2).
--
-- Add-on tables reference core tables; core tables never reference these
-- (decision 0008). Turning the add-on off leaves these rows in place (MOD-4).
--
-- Project photo files go in the private photos bucket under
-- <user_id>/projects/<project_id>/, so the bucket's existing rules, which
-- check the first folder is the user's id, cover them.
--
-- Run after 20261214020000_people_unique_names.sql. Needs
-- public.set_updated_at() from 20261128060000_items_and_photos.sql.
--
-- Covers PROJ-1 to PROJ-5, ARCH-5, DATA-4.

-- ---------------------------------------------------------------------------
-- projects (PROJ-1, PROJ-2)
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  status text not null default 'draft',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_name_not_blank check (btrim(name) <> ''),
  constraint projects_status_valid check (
    status in ('draft', 'in_progress', 'on_hold', 'completed', 'abandoned')
  ),
  -- Lets project items and photos check that the project is the same user's.
  constraint projects_id_user_unique unique (id, user_id)
);

create index projects_user_id_idx on public.projects (user_id, updated_at desc);

comment on table public.projects is
  'Projects add-on. A project, with its status (PROJ-1, PROJ-2). Private to the account (DATA-4).';

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- project_items: a stash item in a project, or a planned one not yet in the
-- stash (PROJ-3, PROJ-4). A stash item has item_id; a planned item has a
-- name and, if known, its item type, such as fabric.
-- ---------------------------------------------------------------------------
create table public.project_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  item_id uuid references public.items (id) on delete cascade,
  planned_name text,
  planned_item_type_id uuid references public.item_types (id) on delete set null,
  -- Such as "outer fabric" or "lining" (PROJ-5, P2).
  role text,
  notes text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  -- Either a stash item or a planned one with a name, not both.
  constraint project_items_stash_or_planned check (
    (item_id is not null and planned_name is null and planned_item_type_id is null)
    or (item_id is null and planned_name is not null and btrim(planned_name) <> '')
  ),
  -- A stash item is in a project once.
  constraint project_items_item_once unique (project_id, item_id)
);

create index project_items_project_idx on public.project_items (project_id, position);
create index project_items_item_idx on public.project_items (item_id);
create index project_items_user_id_idx on public.project_items (user_id);

comment on table public.project_items is
  'Projects add-on. Stash items and planned items in a project (PROJ-3, PROJ-4).';

create trigger project_items_set_updated_at
  before update on public.project_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- project_photos: a project's photos, in order (PROJ-1). Like item photos.
-- ---------------------------------------------------------------------------
create table public.project_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  -- Resized photo, about 1600 px on the long side (decision 0004).
  storage_path text not null,
  -- Small thumbnail, about 30 KB.
  thumbnail_path text not null,
  position integer not null default 0,
  width integer,
  height integer,
  created_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);

create index project_photos_project_idx on public.project_photos (project_id, position);
create index project_photos_user_id_idx on public.project_photos (user_id);

comment on table public.project_photos is
  'Projects add-on. Project photos in order. Files are in the private photos bucket under <user_id>/projects/<project_id>/.';

-- ---------------------------------------------------------------------------
-- Row-level security (ARCH-5, DATA-4). Users see and change only their own.
-- The foreign keys keep items and photos on one of the same user's projects.
-- A stash item must be one of the user's own items.
-- ---------------------------------------------------------------------------
alter table public.projects enable row level security;
alter table public.project_items enable row level security;
alter table public.project_photos enable row level security;

create policy "Read own projects" on public.projects for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Add own projects" on public.projects for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Change own projects" on public.projects for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Delete own projects" on public.projects for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Read own project items" on public.project_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Add own project items" on public.project_items for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (item_id is null or exists (
      select 1 from public.items i where i.id = item_id and i.user_id = (select auth.uid())
    ))
  );
create policy "Change own project items" on public.project_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (item_id is null or exists (
      select 1 from public.items i where i.id = item_id and i.user_id = (select auth.uid())
    ))
  );
create policy "Delete own project items" on public.project_items for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Read own project photos" on public.project_photos for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Add own project photos" on public.project_photos for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Change own project photos" on public.project_photos for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Delete own project photos" on public.project_photos for delete to authenticated
  using (user_id = (select auth.uid()));

-- Signed-out visitors (anon) get nothing.
grant select, insert, update, delete on public.projects, public.project_items, public.project_photos to authenticated;
