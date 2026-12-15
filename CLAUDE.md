# CLAUDE.md

Instructions for Claude Code in this repo. Read this file first in every session.

## What this is

An app for makers to track their stash of supplies, patterns, and tools. Sewing is the first craft. Other crafts come later, so craft-specific details live in data, not in code.

- Requirements: `docs/requirements.md` (IDs such as CAP-1 and MATCH-5)
- Architecture: `docs/architecture.md`
- Decisions: `docs/decisions/` (one short record per major choice)

When a request conflicts with these docs, stop and ask. Do not change scope on your own.

## Current milestone

**M5 Projects and matching (add-on).** Goal: plan projects with patterns, fabrics, and notions from the stash, keep the person, measurement snapshot, sizes, and views for each pattern in a project, mark supplies as allocated, and find which stash fabrics and notions fit a pattern, and which patterns fit a fabric, with the reason for each. Covers PROJ P1 items (PROJ-1 to PROJ-4, PROJ-6 to PROJ-10, PROJ-12 to PROJ-15), INV-6, INV-7, MATCH-1 to MATCH-8, UNIT-4, and UNIT-5 (`docs/architecture.md` Sections 4, 5, and 11; requirements Section 7B). All of it is add-on code in `src/modules/projects` and add-on migrations in `supabase/migrations-projects`, reached from core screens only through the extension registry. Matching uses structured rules, not AI.

- [x] Projects: add-on tables with `user_id` and row-level security for projects and their items, including planned items not yet in the stash. A Projects list on Home, adding a project with a name, notes, photos, and status, changing or deleting one, and adding stash items to it (PROJ-1 to PROJ-4). Pull requests: (1) the `projects`, `project_items` (a stash item, or a planned item by name), and `project_photos` tables in `supabase/migrations-projects/20261214030000_projects.sql`; photo files go in the photos bucket under `<user_id>/projects/<project_id>/` (done, #85, run on both projects); (2) the Projects screens: the list, adding, changing, and deleting a project, adding stash items and planned items, and removing them (done, #86, #87); (3) project photos on the project page, with the first one as its picture in the list (#89).
- [x] A pattern in a project: assign a person, copy their current measurements into the project as a snapshot, suggest sizes from it, and keep the project's own sizes and views, so the same pattern can use different sizes in different projects. The snapshot stays unchanged unless the user updates it, and can be edited for that project alone (PROJ-12 to PROJ-15). Reuses the sizes screen and yardage from M4. Pull requests: (1) the `project_patterns` and `project_measurements` tables in `supabase/migrations-projects/20261214050000_project_patterns.sql` (done, #90, run on both projects); (2) the screen for a pattern in a project: person, snapshot, sizes, and views (done, #91); (3) seeing, editing, and updating the snapshot (#92).
- [x] Status changes and the allocated status: moving a project to in progress offers to mark its consumable items as allocated; completed offers to mark them used or update their remaining amounts; abandoned offers to return them to available; on hold keeps them (PROJ-6 to PROJ-9, INV-6, INV-7). With the add-on off, allocated already shows as available through the registry (MOD-5, P2). Pull requests: (1) the offers after a status change, a reminder on the project page, and returning allocated items when they leave a project or it's deleted (done, #88; product owner asked for this before photos, 2026-12-14).
- [x] Match module: pure TypeScript in `src/modules/projects/rules/`, using the sewing match rule set: Match, Possible match, or left out, with the reason for each; fabric recommendations, multi-value attributes, stretch, weight labels and measures, width and yardage for the selected sizes and views, and amounts (match rules). The Section 8 matching examples as tests. Pull requests: (1) reading a pattern's fabric advice and notions from the saved wording, with rules (decision 0021, product owner 2026-12-14); (2) the match rules for fabrics, with the Section 8 examples (done, #94); (3) the match rules for notions (done, #95).
- [x] Match screens: fabrics in the stash for a pattern (MATCH-1), with a person's suggested sizes or a project's snapshot (MATCH-8); patterns for a fabric (MATCH-2); notions for a pattern (MATCH-3); results grouped as Match and Possible match, with allocated items labelled and wishlist, used, and removed items left out (MATCH-5 to MATCH-7); and matching a new item before saving it (MATCH-4). Pull requests: (1) fabric for a pattern, from the pattern's page and from a pattern in a project, with the views chosen first (done, #96); (2) notions for a pattern (done, #97); (3) patterns for a fabric (done, #98); (4) matching a new item before saving it (done, #99, decision 0022), with matches that have only blanks kept apart, linings left out for now, and the item type first on Add an item (product owner, 2026-12-15).
- [ ] Searching and filtering projects by status, item, person, and date (PROJ-10). Pull requests: (1) search and filters on the Projects list (#100).

Split each item into small pull requests. Update this checklist as items finish. When M5 is done, ask the product owner which milestone is next (architecture Section 11 order: M7 the beta, with M6 offline search wanted before it).

Notes:

- M4 People and sizes is done (2026-12-13): the conversion module (#61); people and dated measurements, with a person page, recording a set on one day, and correcting or deleting a measurement (#74 to #77); no two people with the same name (#80); size suggestions from bust or full hip by garment type, with waist as a fitting note, high bust only when the chart lists it, the slice of the chart around the suggestion, and each garment's own sizes on wardrobe patterns (#79, #80, #82); yardage for the selected sizes and views (#82); and the add-on offered only for collection types with matching and size rules, tested off (#83, decision 0020). The size selection isn't saved until projects keep it (PROJ-12). A person's measurement history (MEAS-4, P2) waits.
- M3b Pattern websites is done (2026-12-13): reading a pattern's website with its chart PDFs and pictures (#64 to #66), size range labels (#68), and finding the website from a photo read on Add an item, where the user confirms the page and the app combines it with the photo read, photos first (#70 to #72). When the photos have both the yardage and body measurement charts, the app doesn't search on its own and offers a button instead (product owner, 2026-12-13). Adding a pattern from a pasted link moved to Later (decision 0019). The test pages `/test/website` and `/test/find` are on previews only.
- Pattern reading reads amounts printed on one line for every size, and flags views with no yardage (2026-12-07, #62).
- M8a is done (2026-11-29): the core is open source at `khayman-dev/onhand-app` (renamed from `maker-app`), with the MIT license, the README and screenshots, and the build-your-own guide (#58, #59). `main` is protected by a ruleset: pull requests only, no force pushes or deletions. Sign-ups are off in both Supabase projects; accounts are added by hand. The sign-in email says OnHand. Vercel skips builds for docs-only changes (`docs/vercel.md`). Production was redeployed with #59 on 2026-11-30, after Vercel's daily build limit reset, and #60 confirmed the docs-only skip.
- M3 is done (2026-11-29): sleeve reading, spot-checked and editable charts, retaking unreadable photos, and choosing between photo and voice values (#44 to #57). Bulk capture moved to Later (decision 0016). The sewing reading rules move into their own file in M8b.
- M2 is done (2026-11-29). Voice entry is live. To test a recording that can't be processed, add `?test-voice-failure` to the Add an item address on a preview. It's always off on the live app.
- M1 is done (2026-11-29). Start using the app on the real stash now (architecture Section 11). stash-live is in its own Supabase organization on the Pro plan, with daily backups, and stash-dev is in a free organization (architecture Section 10, DATA-1). Done 2026-11-29.
- **Reminder before the beta (M7):** set `STASH_AI_MONTHLY_LIMIT` in Vercel for Production, then redeploy (BETA-5, `docs/vercel.md`). Skipped at the open-source release on 2026-11-29, since sign-ups are off. Remind the product owner when M7 starts.
- The product name is OnHand (2026-11-29, decision 0017), in `brand.ts`. Before the beta: visual identity. Logo, app icon to replace the placeholder "M", brand colors, and the first-run welcome (BETA-2). Do it alongside buying the domain. Added by the product owner on 2026-11-28.
- M0 is done: the app is on Vercel at `https://maker-app-khayman.vercel.app` and installs and signs in from the iPhone home screen. Hosting settings are in `docs/vercel.md`.

## Stack

- Next.js (App Router), React, TypeScript (strict mode)
- Tailwind CSS
- Supabase: Postgres, Auth, Storage
- Vercel hosting
- Claude API for photo reading and attribute extraction
- OpenAI transcription API for speech to text (the Claude API does not accept audio)
- Dexie (IndexedDB) for the offline copy, from M6
- Vitest for tests

Ask before adding any other dependency.

## Folder layout

```
src/
  app/                  Routes, screens, and the app shell
    addons.ts           The one place that loads add-ons into the registry
  core/                 Core inventory: items, capture, voice, search, offline, units parsing
    extensions/         The extension registry
    addons/             Reads which add-ons the account has on
    ai/                 AI service layer. One adapter file per provider.
    units/              Units parsing (UNIT-1 to UNIT-3). Pure TypeScript, no UI.
    offline/            Dexie database and sync (M6)
  modules/
    projects/           Projects and Matching add-on
      index.ts          Registers the add-on with the extension registry
      config.ts         Add-on key and display name
      rules/            Conversion, size, and match modules. Pure TypeScript, no UI.
  components/           Shared UI components (core)
  config/brand.ts       Product name and tagline. The only place the name appears.
  lib/supabase/         Supabase clients and typed queries (core)
supabase/
  migrations/           Core SQL migrations, one per change
  migrations-projects/  Add-on SQL migrations
  seed.sql              Sewing item types, attributes, and starting lists (core)
  seed-projects.sql     Sewing matching and size rules (add-on)
  alpha-addons.sql      Turns the add-on on for the alpha
tests/                  Tests, including rules tests from requirements Section 8
docs/                   Requirements, architecture, decisions
```

`src/components`, `src/config`, and `src/lib` count as core. Folders under `src/core` and `src/modules` are created when their milestone starts.

## Rules

### Modules

The app is a core inventory app plus a Projects and Matching add-on, turned on per account (architecture Section 4, decision 0008, ARCH-11, ARCH-12).

- Core code lives in `src/core` and never imports from `src/modules`.
- Add-on code lives in `src/modules/<key>`. It may use core code and connects to core screens only through the extension registry.
- Core tables never reference add-on tables. Add-on migrations stay separate from core migrations.
- Every add-on server route checks the account's add-on flag.

ESLint enforces the import rules, so `npm run lint` fails on a wrong import.

### Naming

- Never hard-code the product name. Use `brand.ts`.
- Use the code name `stash` for internal identifiers: the offline database (`stash-db`), service worker cache names, and the app's own environment variables (`STASH_` prefix).
- Provider keys keep the names their SDKs expect, such as `NEXT_PUBLIC_SUPABASE_URL`, `ANTHROPIC_API_KEY`, and `OPENAI_API_KEY`.
- Keep the brand name out of tables, columns, folders, environment variables, and Supabase and Vercel project names.

### Open source

The repo will go public (architecture Section 13, decision 0009). Keep these true from now on:

- Every key and setting the app reads is an environment variable listed in `.env.example` with a placeholder value (OSS-2).
- Only sample data goes in the repo. No real stash items, personal photos, or tester data in seeds, tests, fixtures, docs, or screenshots (OSS-3).

### Data model

- Shared item fields are columns. Collection-type-specific attributes go in the `attributes` JSONB field and are checked against `attribute_definitions` (ARCH-1, ARCH-2).
- Store every measurement as amount, unit, and original text. Never overwrite what the user entered (UNIT-1 to UNIT-4).
- Every user-owned table has `user_id` and row-level security from the first migration (ARCH-5).
- Schema changes go in a new migration file. Never edit a migration that has run on the live project.

### AI service layer

- Only `src/core/ai/` knows which providers are used (ARCH-6). Screens call functions such as `transcribe`, `readPatternSleeve`, and `extractAttributes`.
- AI calls run on the server. API keys never reach the browser.
- Model names live in one config file inside `src/core/ai/`.
- AI output is a proposal. Nothing is saved until the user reviews it (CAP-6, VOICE-3). Pattern charts are the exception: the user spot-checks them, confirming one entry per chart plus any the app's consistency checks flag, and they're saved marked as spot-checked (decision 0014).
- Never send people or body measurement data to an AI provider (DATA-3). The AI layer is core, so it has no access to add-on tables.

### Photos

- Resize on the phone to about 1600 px on the long side, as JPEG, before upload. Make a thumbnail of about 30 KB for the offline copy.

### Rules engine

- Units parsing (amount, unit, and original text) is core and lives in `src/core/units/`.
- Unit conversion, tolerances, size, and match logic belong to the add-on and live in `src/modules/projects/rules/`. They read settings from the collection type's `rule_sets` row (ARCH-3).
- None of this code touches the UI or the database.
- Each requirements Section 8 example becomes a test. Keep one test that runs the core with every add-on off.

## Working style

- The product owner reviews each change and tests on her iPhone. Keep changes small and focused on one task.
- Work on a branch and open a pull request for each change. Do not push to `main`.
- Explain changes in plain language in the pull request, with the requirement IDs covered.
- Run lint, type check, and tests before each pull request.
- When a choice affects the architecture, add a decision record in `docs/decisions/` using the template there.
- Ask before deleting data, changing the live Supabase project, or changing Vercel settings.
