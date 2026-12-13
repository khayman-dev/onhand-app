# CLAUDE.md

Instructions for Claude Code in this repo. Read this file first in every session.

## What this is

An app for makers to track their stash of supplies, patterns, and tools. Sewing is the first craft. Other crafts come later, so craft-specific details live in data, not in code.

- Requirements: `docs/requirements.md` (IDs such as CAP-1 and MATCH-5)
- Architecture: `docs/architecture.md`
- Decisions: `docs/decisions/` (one short record per major choice)

When a request conflicts with these docs, stop and ask. Do not change scope on your own.

## Current milestone

**M3b Pattern websites (core).** Goal: add a pattern from its website, or from a photo that the app uses to find the website, with the same review and spot check as a sleeve photo. Covers CAP-5, CAP-7, and CAP-11 (decision 0018, `docs/architecture.md` Sections 6 and 11). Core code: the AI functions in `src/core/ai/`, the screens in `src/app/capture/`. Added by the product owner on 2026-12-07, before the rest of M4.

- [x] Website read: `readPatternWebsite(url)` reads the page and any linked size and fabric chart PDFs through the Claude API's web fetch tool, into the same proposal as a sleeve read, checked by `checkSleeve`. Two calls: fetch, then read with the sleeve schema, since web fetch with structured output isn't documented. Counts toward the monthly AI limit (BETA-5). Done 2026-12-07 (#64); the `ai_jobs` website kinds migration is run on stash-dev and stash-live.
- [x] Site test: a test page on previews that reads a pattern link and shows the proposal, like the sleeve test. Try two patterns from each of Seamwork, Sew Over It, Helen's Closet, Sew House Seven, Closet Core, and Ose Patterns, and note in architecture Section 15 where each puts its charts and any that can't be read. The page is `/test/website`. Done 2026-12-07 (#65); results in architecture Section 15. Sew House Seven, Ose, and Sew Over It put charts in images, so a website read also needs chart images: the fetch step lists chart image addresses and the read passes them to the provider by address.
- [x] Chart pictures: the fetch step lists chart picture addresses written in the page, such as a product photo gallery, and the read passes up to six to the provider by address. If a picture can't be fetched, the read runs again without pictures and says so. Also: English only when one chart has several languages, inches when it has several unit systems, the first size row when sizes are printed in several systems, decimal commas such as "0,85", yardage given per size group such as "00-6", rows to the bottom of the chart, and checks for fabric amounts under 10 cm and for sizes in one chart but not the other. Done 2026-12-07 (#66): Sew Over It, Sew House Seven, and Ose read fully. A screenshot fallback waits until the product owner finds she needs it.
- [x] Size range labels: charts can hold two size ranges that share sizes, such as Seamwork's 00–16 and 12–30 or B-cup and D-cup ranges. When a chart has two ranges, each chart entry keeps its range label, from photos and websites. Charts with one range have no label (product owner, 2026-12-07). Done 2026-12-13 (#68): the read keeps the label, spot checks and consistency checks treat each range as its own rows, and charts show one table per range. Tested on Seamwork. The field list migration `20261213000000_chart_size_ranges.sql` (data only) is run on stash-dev and stash-live.
- [ ] Find the website from a photo: after a photo read, `findPatternWebsite` proposes the publisher's page from the brand, name, and number. The user confirms the link, then the app reads it and fills in what the photo didn't have. Values that disagree are shown side by side, as with voice and photo. The link is saved as the Pattern link with tracking parameters removed. If the site can't be read, keep the link and continue with the photo read (CAP-5, CAP-7, CAP-11, VOICE-7). Three pull requests: (1) `findPatternWebsite` and the `/test/find` page on previews, done 2026-12-13 (#70) and tested; (2) after a photo read on Add an item, the app searches on its own and the user confirms a page as the Pattern link, done 2026-12-13 (#71); (3) reading the confirmed page and combining it with the photo read, with the photos winning where both have a chart (product owner, 2026-12-13).

Adding a pattern from a pasted link moved to Later on 2026-12-13 (product owner, decision 0019).

Split each item into small pull requests. Update this checklist as items finish. When M3b is done, go back to M4 below.

**Next: M4 People and sizes (add-on).** Goal: record the people you sew for and their dated body measurements, and get size suggestions for a pattern from its body measurement chart, with the reason for each. Covers MEAS-1 to MEAS-3, SIZE-1 to SIZE-4, MOD-2, MOD-3, and the conversion module (UNIT-4, UNIT-5) (`docs/architecture.md` Sections 4, 5, and 11). All of it is add-on code in `src/modules/projects` and add-on migrations in `supabase/migrations-projects`, reached from core screens only through the extension registry.

- [x] Conversion module: converts between yd, m, in, cm, mm, oz, and gsm, and applies tolerances from the sewing rule set, never changing saved values (UNIT-4, UNIT-5). Pure TypeScript in `src/modules/projects/rules/`, with the Section 8 examples as tests. Done 2026-12-07 (#61).
- [ ] People and dated measurements: add-on tables with `user_id` and row-level security, and People screens added through the registry. A new measurement adds a record; the latest of each type is current (MEAS-1 to MEAS-3, DATA-4). Never sent to an AI provider (DATA-3).
- [ ] Size module and suggestions: compare a person's current measurements with a pattern's body measurement chart using the sewing size rules, suggest sizes with the measurements compared, and let the user change the selection (SIZE-1 to SIZE-3). Body measurement names kept as printed, such as "Seat", need a match to a measurement type or a clear message. Charts marked "not checked yet" should say so next to a suggestion. Charts with two size ranges suggest a size in each.
- [ ] Yardage for the selected sizes and views (SIZE-4).
- [ ] With the add-on off, everything above is hidden and the core works as before (MOD-2), with a test. The add-on is offered only for collection types with matching and size rules (MOD-3).

When M4 is done, replace this section with M5 from `docs/architecture.md` Section 11.

Notes:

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
