# Supabase

Two projects: `stash-dev` for testing and `stash-live` for the real stash.

## Applying database changes

Migrations are applied by hand in the Supabase SQL Editor for now.

1. Open the project, then **SQL Editor**, then **New query**.
2. Paste the whole migration file and click **Run**. Core migrations are in `migrations/`. Projects and Matching add-on migrations are in `migrations-projects/` (decision 0008). Run files from both folders together in name order. The name starts with the date.
3. If the change comes with seed data, run the seed files next: `seed.sql` (core), then `seed-projects.sql` (add-on). Both are safe to run more than once.
4. Record the run in the table below, in the same pull request or the next one.

For the alpha, run `alpha-addons.sql` after the `account_addons` migration to turn the add-on on. It turns it on for every account that exists, so on a new project sign in once first, then run it. Safe to run more than once.

Always run on `stash-dev` first. Run on `stash-live` only after the change is merged and checked on dev. Never edit a migration that has run on `stash-live`. Write a new one instead.

## Applied migrations

| Migration | stash-dev | stash-live |
|---|---|---|
| `20261128000000_configuration_tables.sql` + `seed.sql` | 2026-11-28 | 2026-11-28 |
| `20261128010000_collection_types.sql` | 2026-11-28 | 2026-11-28 |
| `20261128020000_remove_rule_sets_from_core.sql` | 2026-11-28 | 2026-11-28 |
| `migrations-projects/20261128030000_rule_sets.sql` | 2026-11-28 | 2026-11-28 |
| `20261128040000_account_addons.sql` | 2026-11-28 | 2026-11-28 |
| `20261128050000_revoke_unused_privileges.sql` | 2026-11-28 | 2026-11-28 |
| `seed.sql` (renamed tables) + `seed-projects.sql` | 2026-11-28 | 2026-11-28 |
| `alpha-addons.sql` | 2026-11-28 | 2026-11-28 |
| `20261128060000_items_and_photos.sql` | 2026-11-28 | 2026-11-28 |
| `20261129000000_item_titles.sql` (data only) | 2026-11-29 | 2026-11-29 |
| `20261129010000_spoken_descriptions.sql` | 2026-11-29 | 2026-11-29 |
| `20261130000000_yardage_material.sql` (data only) | 2026-11-29 | 2026-11-29 |
| `20261130010000_ai_jobs.sql` | 2026-11-29 | 2026-11-29 |
| `20261130020000_finished_measurements.sql` (data only) | 2026-11-29 | 2026-11-29 |
| `20261207000000_ai_jobs_website_kinds.sql` | 2026-12-07 | 2026-12-07 |
| `20261207010000_list_value_aliases.sql` | 2026-12-07 | 2026-12-07 |
| `20261213000000_chart_size_ranges.sql` (data only) | 2026-12-13 | 2026-12-13 |
| `migrations-projects/20261213010000_people_and_measurements.sql` | 2026-12-13 | 2026-12-13 |
| `20261213020000_measurement_types.sql` (data only) | 2026-12-13 | 2026-12-13 |
| `20261213030000_list_value_descriptions.sql` | 2026-12-13 | 2026-12-13 |
| `20261213040000_measurement_type_order.sql` | 2026-12-13 | 2026-12-13 |
| `migrations-projects/20261214010000_size_rules_by_garment_type.sql` | 2026-12-13 | 2026-12-13 |
| `migrations-projects/20261214020000_people_unique_names.sql` | 2026-12-13 | 2026-12-13 |
| `migrations-projects/20261214030000_projects.sql` | 2026-12-13 | 2026-12-13 |
| `migrations-projects/20261214040000_project_photo_descriptions.sql` | 2026-12-14 | 2026-12-14 |
| `migrations-projects/20261214050000_project_patterns.sql` | 2026-12-14 | 2026-12-14 |
| `20261215000000_more_fabric_types.sql` (data only) | 2026-12-15 | 2026-12-15 |
| `migrations-projects/20261215010000_construction_by_fabric_type.sql` (data only) | 2026-12-15 | 2026-12-15 |

## Accounts

The app doesn't create accounts (decision 0017). In each project, open Authentication, then Sign In / Providers, and turn off **Allow new users to sign up**. Add each person under Authentication, then Users, then **Add user**, with their email. They then sign in with an emailed code as usual.

## Email

See `templates/README.md` for the sign-in email, custom SMTP, and sign-in addresses.
