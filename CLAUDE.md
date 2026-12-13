# CLAUDE.md

Instructions for Claude Code in this repo. Read this file first in every session.

## What this is

An app for makers to track their stash of supplies, patterns, and tools. Sewing is the first craft. Other crafts come later, so craft-specific details live in data, not in code.

- Requirements: `docs/requirements.md` (IDs such as CAP-1 and MATCH-5)
- Architecture: `docs/architecture.md`
- Decisions: `docs/decisions/` (one short record per major choice)

When a request conflicts with these docs, stop and ask. Do not change scope on your own.

## Current milestone

**M4 People and sizes (add-on).** Goal: record the people you sew for and their dated body measurements, and get size suggestions for a pattern from its body measurement chart, with the reason for each. Covers MEAS-1 to MEAS-3, SIZE-1 to SIZE-4, MOD-2, MOD-3, and the conversion module (UNIT-4, UNIT-5) (`docs/architecture.md` Sections 4, 5, and 11). All of it is add-on code in `src/modules/projects` and add-on migrations in `supabase/migrations-projects`, reached from core screens only through the extension registry.

- [x] Conversion module: converts between yd, m, in, cm, mm, oz, and gsm, and applies tolerances from the sewing rule set, never changing saved values (UNIT-4, UNIT-5). Pure TypeScript in `src/modules/projects/rules/`, with the Section 8 examples as tests. Done 2026-12-07 (#61).
- [x] People and dated measurements: add-on tables with `user_id` and row-level security, and People screens added through the registry. A new measurement adds a record; the latest of each type is current (MEAS-1 to MEAS-3, DATA-4). Never sent to an AI provider (DATA-3). Three pull requests: (1) the `people` and `measurement_records` tables and the `current_measurements` view, in `supabase/migrations-projects/20261213010000_people_and_measurements.sql`, plus the fuller list of 39 measurement types from the product owner's measurement sheets in `20261213020000_measurement_types.sql` (core, data only). Only bust, high bust, waist, and hip have other names for matching pattern charts, since they pick sizes; fitting measurements match only their exact name (product owner, 2026-12-13), and a how-to-measure description for each in `20261213030000_list_value_descriptions.sql`, to show when recording a measurement. Done 2026-12-13 (#74); all three migrations are run on stash-dev and stash-live; (2) the People list, adding a person, and changing or deleting one, with People on Home only when the add-on is on, done 2026-12-13 (#76) and tested; (3) recording dated measurements and showing the current ones: a person page with their current measurements, and one screen to record a set taken on one day, every type listed with how to take it, High bust, Full bust, Waist, and Full hip first (product owner, 2026-12-13; `20261213040000_measurement_type_order.sql`, data only, run on stash-dev and stash-live). Tapping a current measurement corrects its value or date or deletes it, and your own types can be renamed. Done 2026-12-13 (#77) and tested. "Back waist length" is its own measurement and keeps that name (product owner, 2026-12-13). A person's full history of one measurement (MEAS-4, P2) waits.
- [x] Size module and suggestions (two pull requests: (1) the size module in `src/modules/projects/rules/size.ts` with the Section 8 size examples as tests, and the size rules by garment type in `20261214010000_size_rules_by_garment_type.sql` (add-on, data only): tops, coats, and jackets are picked by bust, pants, skirts, and shorts by full hip, dresses by bust and hip, and other types by bust, or hip with no bust. Waist is a fitting note that never picks the size. High bust counts only when the chart lists it (product owner, 2026-12-13). Done 2026-12-13 (#79); the migration is run on stash-dev and stash-live; (2) the screen to choose a person on a pattern and see the suggestion, reached from a "Sizes for a person" button on patterns, added through the registry. It shows the slice of the chart around the suggestion with the person's measurements, and on patterns with several garments, which garment each size is for. The size selection isn't saved until projects (PROJ-12, M5). No two people in an account share a name (product owner, 2026-12-13; `20261214020000_people_unique_names.sql`, run on stash-dev and stash-live). Done 2026-12-13 (#80) and tested): compare a person's current measurements with a pattern's body measurement chart using the sewing size rules, suggest sizes with the measurements compared, and let the user change the selection (SIZE-1 to SIZE-3). Body measurement names kept as printed, such as "Seat", need a match to a measurement type or a clear message. Charts marked "not checked yet" should say so next to a suggestion. Charts with two size ranges suggest a size in each.
- [x] Yardage for the selected sizes and views (SIZE-4). On the sizes screen, under Sizes to make: each material, view, and width with the amount for each selected size, and the largest to buy when they differ (`src/modules/projects/rules/yardage.ts`). Views can be narrowed with chips; with none chosen, every view shows. On a pattern with garments sized differently, such as a jacket by bust and pants by hip, each garment has its own sizes, and each view's yardage follows the garment its name matches (product owner, 2026-12-13). Bust, waist, and hip are always shown in that order. Done 2026-12-13 (#82) and tested.
- [ ] With the add-on off, everything above is hidden and the core works as before (MOD-2), with a test. The add-on is offered only for collection types with matching and size rules (MOD-3): an add-on prepare step reads which collection types have both rule sets, and add-on screens and actions are limited to them (decision 0020).

Split each item into small pull requests. Update this checklist as items finish. When M4 is done, replace this section with M5 from `docs/architecture.md` Section 11.

Notes:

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
