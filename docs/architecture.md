# OnHand Architecture

**Status:** Draft 4, for M1 onward
**Covers:** Alpha (one user, iPhone and computer), with clear paths to the beta and the open-source release
**Based on:** Maker App Requirements, Draft 8
**Changes from Draft 3:** The app is now a personal tool and portfolio project, with an invite-only beta and a public repo later (decision 0009). Removed paid plans and GA references. Added the monthly AI limit (BETA-5) to the AI layer, invite-only sign-up and per-account add-on settings to security, beta AI costs, an open-source section (new Section 13), and milestones M7 Beta and M8 Open-source release. Updated open questions.

**Changes from Draft 2:** Split the app into a core and a Projects and Matching add-on (new Section 4, Modules). Renamed the `crafts` table to `collection_types`. Moved `rule_sets` to the add-on. Added the `account_addons` table, the extension registry, and the import boundary rule. Split the data model and build plan into core and add-on parts. Added M0 follow-up tasks, since M0 was 8 of 10 items done when this draft was written.

---

## 1. Decisions at a glance

| Area | Choice | Why |
|---|---|---|
| Project type | Personal tool and portfolio project. Public, open-source repo later, timing still open. No paid plans. | Requirements Draft 8 and decision 0009. |
| Product structure | Core inventory app plus an optional Projects and Matching add-on | The core serves any inventory. The add-on serves makers and can be turned off, so a fork for another craft or inventory can start from the core alone. |
| App type | Installable web app (PWA), added to the iPhone home screen | Meets MOB-1. One codebase for phone and computer. |
| Front end | Next.js (React) with TypeScript and Tailwind CSS | Popular, well documented, and recognizable on a resume. Claude Code works well with it. |
| Hosting | Vercel | Free for personal projects. Automatic preview builds for each change. |
| Web address | Free Vercel address for the alpha. Own domain before the beta. | The alpha has one user. Beta testers get a clear, trusted address. |
| Database, sign-in, photos | Supabase (Postgres, Auth, Storage) | One service covers data, accounts, and photo files. Row-level security keeps each user's data separate from day one. |
| Sign-in | Email with a one-time code, sent through Resend | Built and tested in M0. |
| Photo uploads | Resized on the phone to about 1600 px on the long side before upload | Saves storage, upload time, and AI cost. 1600 px keeps sleeve text and charts readable. |
| Photo and text reading | Claude API (vision and structured output) | Reads pattern sleeves and turns spoken descriptions into attribute values. |
| Speech to text | OpenAI transcription API (gpt-4o-mini-transcribe to start) | Low cost, accurate, and accepts the audio format iPhone Safari records. |
| Offline data | IndexedDB on the phone (via the Dexie library), plus a service worker | Meets MOB-5 and MOB-6. |
| Code and workflow | GitHub repo, built with Claude Code | Commit history, decision records, and a live link for the portfolio. The repo goes public for the open-source release. |
| License | Open-source license, MIT unless decided otherwise (OSS-1) | MIT is the simplest and most common choice. Still an open question in the requirements. |
| Tests | Vitest | Set up in M0. |
| Product name | Kept in one brand config file. Internal code name `stash`. | The product name can change later with no code changes. See Section 12. |

## 2. How the pieces fit

```
iPhone (home screen app)            Computer (browser)
  - Camera and microphone             - Full editing
  - Offline copy of stash
         \                            /
          \                          /
           Next.js app on Vercel
           - App shell (loads core and add-ons)
           - Core: items, capture, search, offline
           - Add-on: projects and matching
           - Server routes (hold API keys)
           - AI service layer (core)
             |            |              \
             v            v               v
        Supabase       Claude API     OpenAI transcription
        - Postgres     (photos and    (audio to text)
        - Auth          text to
        - Photo files   attributes)
```

- The phone and computer talk only to the Next.js app and Supabase.
- AI calls run on the server, so API keys never reach the phone.
- The AI service layer is the only code that knows which AI providers are used (ARCH-6).
- The add-on uses core services. The core never calls the add-on (ARCH-12).

## 3. Data model

The model follows ARCH-1, ARCH-2, ARCH-5, and ARCH-8. Every user table holds a `user_id`, so the beta can add accounts without a data migration.

### Core configuration (defines each collection type)

| Table | Holds |
|---|---|
| collection_types | Sewing now. Knitting, quilting, and non-craft inventories later. Includes a `kind` (craft or other) and a display label. Renamed from `crafts` in Draft 3. |
| item_types | Fabric, pattern, interfacing, thread, zipper, buttons, other notion. Each belongs to a collection type. |
| attribute_definitions | Each attribute's key, label, data type (text, list, number, measurement, date), allowed units, and which item types use it. |
| list_values | Starting lists, plus values each user adds (STASH-3). |

Voice entry and photo reading build their AI prompts from `attribute_definitions`. A new collection type's attributes then work with voice entry with no extra setup (ARCH-7).

### Core stash

| Table | Holds |
|---|---|
| items | Shared attributes: collection type, item type, name, status, storage location, date acquired (with precision: day, month, or year), remaining amount, notes. Type-specific attributes sit in one flexible `attributes` field (JSONB), checked against `attribute_definitions`. |
| photos | Photo file location, thumbnail location, and order. A pattern's front and back sleeve photos belong to one item. |
| spoken_descriptions | Text of each spoken description. Audio is deleted once the text is saved (VOICE-6). |
| ai_jobs | Every photo read and voice recording sent to an AI provider, including reads that run in the background on the server: user, kind, status, date, and the result for the screen to pick up. The monthly AI limit counts these rows (BETA-5). |

**Status values.** The `items.status` column allows wishlist, available, allocated, used, and removed. Only add-on code sets allocated. Core screens get their status list from the extension registry, so allocated appears only when the add-on is on. With the add-on off, core screens show allocated items as available (MOD-5).

Pattern charts (yardage, body measurements, views, fabric recommendations, notions) are stored as structured lists inside the pattern's attributes. They are core data. The add-on's matching and size code reads them.

Every measurement is stored as an amount, a unit, and the original text. For example, "2 1/2 yd" is stored as amount 2.5, unit yd, text "2 1/2 yd" (UNIT-1 to UNIT-3).

Wishlist items are items with a status of wishlist (WISH-1).

### Core account settings

| Table | Holds |
|---|---|
| account_addons | One row per user and add-on: add-on key (`projects`), enabled flag, and dates. Row-level security like every other table. Users can read their own rows but not change them. The product owner sets them with SQL (decision 0009). |

### Projects and Matching add-on

| Table | Holds |
|---|---|
| rule_sets | Matching and size rules per collection type, such as which measurements a dress uses (ARCH-3). Moved out of core configuration in Draft 3. |
| people | Name, relationship, notes. Shared across crafts (ARCH-9). |
| measurement_records | One dated measurement per row: person, measurement type from the `measurement_type` list, amount, unit, original text, and the date measured. New values add rows, so history is kept (MEAS-3). The `current_measurements` view gives each person's latest of each type. |
| projects | Name, status, notes, photos. |
| project_items | Items in a project, with role and planned flag (PROJ-3 to PROJ-5). |
| project_patterns | Pattern, person, selected sizes and views, and the measurement snapshot (PROJ-12 to PROJ-15). |

Add-on tables reference core tables (such as `items`). Core tables never reference add-on tables. Turning the add-on off leaves its rows in place (MOD-4).

## 4. Modules

### Folder layout

```
src/
  app/                  Next.js routes and the app shell
  core/                 Items, capture, voice, search, offline, units parsing, AI layer
    extensions/         The extension registry
  modules/
    projects/           Projects, people, measurements, size, match
      index.ts          Registers the add-on with the extension registry
  config/
    brand.ts
supabase/
  migrations/           Core migrations
  migrations-projects/  Add-on migrations (or a clear name prefix, if the tooling needs one folder)
```

### The dependency rule

- `src/core` never imports from `src/modules`.
- `src/modules/projects` may import from `src/core`.
- The app shell in `src/app` is the one place that loads the add-ons. It calls each add-on's `index.ts` to register it.
- An ESLint `no-restricted-imports` rule enforces this, so a mistake fails the lint check.

### Extension registry

The core defines a small registry. Add-ons register into it when they're on. The registry supports:

- **Navigation entries,** such as Projects and People.
- **Item detail panels,** such as "Used in projects" on an item.
- **Extra statuses,** such as allocated.
- **Search filters,** such as "in a project."
- **Item actions,** such as "Find matching patterns" on a fabric.
- **Export sections,** so CSV export includes add-on data (CSV-5, MOD-6).

Core screens render whatever the registry holds. With the add-on off, nothing is registered, and the core looks complete on its own.

### Turning the add-on on or off

- On sign-in, the app reads the user's `account_addons` rows.
- The app shell registers only the add-ons that are on.
- Server routes for the add-on check the flag too, so a hidden screen can't be reached by URL.
- For the alpha, `supabase/alpha-addons.sql` turns the add-on on for every account, since yours is the only one.
- Beta testers get the add-on too (decision 0009). In M7, an add-on migration turns it on automatically when a new account is created, so a tester has it from their first sign-in with no manual step. The flag can still be turned off for one account with SQL, for example to test the core on its own (MOD-2).

### Units

- **Core units:** parsing fractions and decimals and storing amount, unit, and text (UNIT-1 to UNIT-3).
- **Add-on conversions:** converting between units and applying tolerances (UNIT-4, UNIT-5). These live in the add-on's units code and use the core parser.

## 5. Rules engine (add-on)

Matching, size suggestions, and unit conversion run in TypeScript code inside `src/modules/projects`, separate from the screens.

- **Conversion module:** converts between yards, meters, inches, centimeters, millimeters, oz, and gsm, and applies the tolerances. Saved values never change (UNIT-4).
- **Size module:** compares a person's measurements to a pattern's chart using the size rules.
- **Match module:** returns Match, Possible match, or Left out, with a reason for each result.

Each module reads its settings from the collection type's rule set. The add-on acceptance examples in the requirements become automated tests.

The match module has a simple interface, so AI matching can be added beside it later (ARCH-4).

## 6. AI service layer (core)

| Function | Input | Output | Provider to start |
|---|---|---|---|
| transcribe | Audio recording | Text | OpenAI gpt-4o-mini-transcribe |
| readPatternSleeve | Up to six photos of the sleeve and/or instructions | Proposed pattern attributes, including whole charts | Claude API |
| extractAttributes | Transcript and item type | Proposed attribute values and notes | Claude API |
| readPatternWebsite | A pattern's web address | The same proposal as readPatternSleeve, from the page, its linked size and fabric chart PDFs, and chart pictures on the page. The fetch step lists the pictures' addresses, and the read passes them to the provider by address. | Claude API web fetch |
| findPatternWebsite | Brand, name, and number read from a photo | A proposed link for the user to confirm | Claude API web search |

- Each function returns proposed values in a fixed format built from `attribute_definitions`. The review screen shows them before anything is saved (CAP-6, VOICE-3).
- Pattern charts are spot-checked, not reviewed entry by entry (CAP-6, decision 0014). The app runs consistency checks on each chart, such as amounts that drop as sizes go up. It asks the user to confirm one entry it chose, plus any flagged entries, and saves the chart marked as spot-checked.
- When a photo read and a voice description disagree, the review screen shows both values (VOICE-7).
- Websites are read through the Claude API's server-side web fetch and web search tools, not fetched by the app's server (decision 0018). Web fetch reads only an address the user gave or confirmed, and the chart PDFs it links to. A website read uses the same checks and spot check as a sleeve read.
- Only item photos, audio, and transcripts go to AI providers. The AI layer is in core and has no access to add-on tables, so people and measurements never reach it (DATA-3).
- Swapping a provider means changing one adapter file. This matters because OpenAI has announced a retirement date for gpt-4o-mini-transcribe.

**Background reads (CAP-10, Later):** bulk capture is planned for later (decision 0016). If it's built, bulk capture saves photos first and adds a row to `ai_jobs`. A server job processes the queue and stores proposed values for the review list. The user can keep capturing while reads run. Today a sleeve read already runs on the server and keeps its result in `ai_jobs`, so the phone can sleep while it runs.

**Monthly AI limit (BETA-5):**

- Every photo read and voice recording adds a row to `ai_jobs`, including reads that run right away, so one query counts a user's use for the month.
- Before calling a provider, the AI layer checks the count against the limit. The limit is a server setting, `STASH_AI_MONTHLY_LIMIT`, so changing it needs no code change.
- At the limit, photo reads and voice recordings pause with a clear message. Capture without AI, manual entry, search, and existing data keep working.
- Build the count into the AI layer in M2 and M3, so it's in place before the beta. For the alpha, the limit can be left unset (no limit).
- Each provider account also keeps its own monthly spend limit (Section 10), as a second guard.

## 7. iPhone specifics

- **Install to the home screen.** Safari can clear stored data for websites after seven days without a visit. Home screen web apps are exempt from that limit and keep their own storage, so the alpha should always be opened from the home screen icon.
- **Ask for persistent storage.** The app calls the browser's persistent storage request on start.
- **Keep the offline copy small.** The phone stores item records and small thumbnails (about 30 KB each), not full photos.
- **Camera:** a standard photo input that opens the rear camera (MOB-2).
- **Photo resizing:** before upload, the phone resizes each photo to about 1600 px on the long side and saves it as JPEG. It also makes the thumbnail. The full-size original stays only on the phone.
- **Microphone:** the browser's recording feature. Permission is requested on the first recording (DATA-6). Test early how often iPhone asks again in a home screen app.

## 8. Offline search (core)

- The service worker caches the app's screens so it opens with no connection.
- After each sync, the phone saves a copy of the active stash and thumbnails in IndexedDB, with the sync date.
- Search and the photo grid run on that local copy, both online and offline. This also makes search fast in a store.
- Capture, voice entry, matching, and edits need a connection (MOB-6).

## 9. Security and data protection

- Supabase Auth sign-in, even for the alpha.
- Row-level security on every user table, core and add-on: users see only rows with their own `user_id` (DATA-4, BETA-1).
- **Invite-only sign-up (BETA-1):** before the beta, turn off new sign-ups on stash-live and invite each tester from the Supabase dashboard. Testers then sign in with an emailed code, as in decision 0006. Email links aren't used, since a link opens Safari and the home screen app stays signed out.
- **Add-on for testers:** every beta account gets the add-on from its first sign-in (Section 4). Row-level security keeps each tester's people and measurements private (DATA-4).
- **Account deletion and export (DATA-5):** a tester can export their data and delete their account, including photos in Storage and add-on data.
- API keys stay in server settings on Vercel, never in the repo. `.env.example` lists every variable the app reads (OSS-2).
- Backups: Supabase Pro includes daily backups (DATA-1). CSV export (CSV-5) gives a second copy you control.
- Delete confirmations for items, projects, people, and measurements (DATA-2).
- Account deletion and export cover add-on data even when the add-on is off (MOD-6).

## 10. Costs for the alpha

| Item | Monthly cost | Notes |
|---|---|---|
| Vercel | $0 | Hobby plan covers personal, non-commercial use, which this app stays. |
| Supabase | $0 while building, then $25 | Free plan pauses after a week without use and has no backups. Supabase sets the plan per organization, not per project, and each extra project in a Pro organization adds about $10. So stash-live gets its own organization on Pro, and stash-dev stays in a free organization. Do this before entering the real stash. |
| Resend | $0 | Free tier covers sign-in emails for the alpha. |
| Claude API | About $2 to $15 | Roughly a few cents per sleeve or website read, plus about 1 cent per web search to find a pattern's website. Entering the first 200 to 300 patterns costs the most. |
| OpenAI transcription | Under $1 | About 0.3 cents per minute of audio. |
| Domain name | $0 for the alpha | Added before the beta. About $1 a month, billed yearly. |
| **Total** | **About $25 to $40** | Within the $50 budget. |

The Claude and OpenAI API accounts are separate from Claude and ChatGPT subscriptions. Set a monthly spend limit on each.

**Beta (three to five testers):** the main new cost is AI. A tester who enters 100 to 200 patterns costs roughly $2 to $10 in sleeve reads, and voice recordings add little. With five testers, plan on about $10 to $50 more in the first month, then less once stashes are entered. That can push the total past $50 for a month, so set BETA-5's limit from the alpha's real cost per read, and keep the provider spend limits as a backstop. These are estimates; check them against the alpha's actual bills.

## 11. Build plan

Each milestone ends with something usable on the iPhone.

| Milestone | Part | Scope | Key requirements |
|---|---|---|---|
| M0 Setup | Core | Repo, Next.js app, Supabase dev and live projects, sign-in, deploy to Vercel, install on iPhone home screen, module boundary | ARCH-5, ARCH-11, ARCH-12, MOB-1, MOD-1 |
| M1 Fast capture | Core | Rough records from a photo, item edit, core units parsing, photo grid, keyword search and filters | STASH-1 to 3, STASH-5, CAP-1 to 3, SRCH-1 to 5, MOB-2, UNIT-1 to 3 |
| M2 Voice entry | Core | Record, transcribe, propose values, review screen | VOICE-1 to 6, VOICE-8, MOB-7, DATA-6 |
| M3 Pattern reading | Core | Sleeve photo reading, chart spot checks and editing, retaking unreadable photos, voice and photo values that disagree | CAP-4, CAP-6, CAP-7, VOICE-7 |
| M3b Pattern websites | Core | Read a pattern's website and its linked chart PDFs, find the website from a photo, size range labels on charts | CAP-5, CAP-7, CAP-11 |
| M4 People and sizes | Add-on | People, dated measurements, size suggestions, conversion module | MEAS-1 to 3, SIZE-1 to 4, MOD-2, MOD-3 |
| M5 Projects and matching | Add-on | Projects, snapshots, allocated status, match module | PROJ P1 items, INV-6, INV-7, MATCH-1 to 8, UNIT-4, UNIT-5 |
| M6 Offline and export | Core | Offline search, CSV export with registry export sections, backups confirmed | MOB-5, MOB-6, CSV-5, DATA-1 |
| M7 Beta | Core and add-on | Product name and domain, invite-only sign-up, add-on on for new accounts, first-run guide, feedback link, usage measures with consent, monthly AI limit turned on, account export and deletion | BETA-1 to BETA-5, DATA-4, DATA-5, MOD-6 |
| M8a Open-source release of the core | Repo | MIT license, complete `.env.example`, README with screenshots and setup, build-your-own guide, check that no personal data is in the repo, live app closed to new sign-ups and AI limit set, repo made public with `main` protected | OSS-1 to OSS-7 |
| M8b Add-on in the open-source release | Repo | The finished add-on and its setup in the README, sample-data seed, sewing reading rules in their own file (Section 13) | OSS-3 to OSS-7 |

Bulk capture (CAP-8 to CAP-10) moved out of M3 to Later on 2026-11-29, by the product owner (decision 0016).

VOICE-7 (show both values when a spoken description and a photo read disagree) moved from M2 to M3 on 2026-11-29, by the product owner: photo reading arrives in M3, so there is nothing to disagree with before then.

**M3b (added 2026-12-07 by the product owner, decision 0018):** pattern websites come before the rest of M4. The conversion module, the first part of M4, is already done.

Adding a pattern from a pasted link moved out of M3b to Later on 2026-12-13, by the product owner (decision 0019). M3b still reads websites, reached from a photo (CAP-11). M3b was done on 2026-12-13.

**Alpha 2 (added 2026-12-15 by the product owner):** after M5, the product owner uses every feature on the live app with her real stash before anyone else does, and what she finds is fixed. Then the next milestone is chosen (`docs/alpha2-checklist.md`).

**Order (changed 2026-11-29 by the product owner, decision 0017):** M0 to M3 (the alpha), then M8a (the core goes public), then M4 and M5 (the add-on), then M7 (the beta), then M8b (the add-on goes public). M6 and the P2 requirements fit in where they're useful; offline search is wanted before the beta.

### M0 status and follow-up

Done when this draft was written (8 of 10 M0 items):

- The app, with its brand file, home screen settings, icon, and offline screens
- Supabase connection and email sign-in with a code, tested end to end
- Configuration tables and sewing data on stash-dev
- Vitest, with a first test
- stash-dev fully set up, including custom email through Resend, the email template, and URL settings
- stash-live created, not yet set up
- A cloud environment named "maker-app" so future sessions can reach stash-dev

Added by this draft, to finish before M1 starts:

1. Rename the `crafts` table to `collection_types` and add `kind` and a display label. Rename the matching foreign keys. Only stash-dev has data, so a simple migration is enough.
2. Move `rule_sets` and its sewing seed data into an add-on migration. If `rule_sets` doesn't exist yet, create it in the add-on migrations later in M4.
3. Add the `account_addons` table with row-level security, and seed the add-on as on for your account.
4. Create `src/core`, `src/modules/projects`, and the extension registry, with no add-on features yet.
5. Add the ESLint `no-restricted-imports` rule for the dependency rule.
6. Add the module rules to CLAUDE.md.
7. Copy Requirements Draft 7 and this architecture draft into `/docs`, and add a decision record for the module split.

**Before the beta:** settle the product name, buy the matching domain, and add it in Vercel. Update the Supabase sign-in redirect addresses and the Resend sending domain. Reinstall the home screen app from the new address, since the offline copy is stored per address.

**Start using the app after M1.** Fast capture is the biggest adoption risk, so real use should begin as early as possible.

**Early test for M3:** before building sleeve reading, give Claude photos of five of your own pattern sleeves and check how well it reads the yardage and body measurement charts.

## 12. Naming

The product name is not final. The code is built so a rename needs no code changes.

- **Brand config file:** `src/config/brand.ts` holds the display name, short name, and tagline. Every screen, page title, and email template reads from it.
- **Home screen install settings:** the app's name and short name in the PWA manifest are built from the brand config file.
- **Internal code name:** `stash`. Use it for every internal identifier, such as the offline database (`stash-db`), service worker cache names, and environment variables (`STASH_` prefix). These names never change, because renaming the offline database or caches would wipe the offline copy on every phone.
- **Add-on keys:** internal and stable, such as `projects`. The add-on's display name lives in its own config and can change.
- **Leave the brand name out of:** database tables and columns, folder names, environment variables, and Supabase and Vercel project names.
- **Sign-in emails and redirect addresses:** read the name from the brand config file and the address from the current domain.
- **Repo name:** can follow the brand. GitHub renames repos and redirects old links.
- **Later native apps:** choose neutral app IDs, since they can't change after release.
- **A rename then means:** editing `brand.ts`, swapping the icon and logo files, adding the new domain in Vercel with a redirect from the old one, and renaming the repo.

## 13. Open-source release

The repo goes public so technical makers can run their own copy and adapt it to their craft (OSS-1 to OSS-7). Most of this is already how the app is built. The release adds the pieces a stranger needs.

**Keep true from now on:**

- Every key and setting the app reads is an environment variable listed in `.env.example`, with a placeholder value (OSS-2). Settings kept outside the code, such as the Resend key in Supabase's email settings, are described in the README.
- The repo holds only sample data. Real stash items, personal photos, and tester data never go in seeds, tests, fixtures, or docs (OSS-3). Screenshots for the README come from stash-dev with sample items.
- Craft-specific details stay in data (`seed.sql`, `seed-projects.sql`), not in code, so a fork changes data, not screens (ARCH-2, ARCH-3).

**Added for the release (M8a for the core, M8b for the add-on, decision 0017):**

- `LICENSE` file (OSS-1).
- A sample-data seed, separate from the sewing configuration seed, so a new copy has a few items to look at (M8b).
- README (OSS-4, OSS-6): what the app does, screenshots, the outside accounts needed (Supabase, Vercel, Resend, Anthropic, OpenAI), setup steps in order (migrations from both folders, seeds, email settings, environment variables), and a note that it's a personal project shared as is.
- Build-your-own guide (OSS-5): how to add a collection type, item types, attributes, and starting lists, and optionally rules, using Claude Code with `CLAUDE.md` and `/docs`.
- A last check of the repo and its history for secrets and personal data before it goes public.
- When the repo goes public, protect `main`: require a pull request before merging (0 approvals, since the owner can't approve their own), block force pushes, and restrict deletions. On a free GitHub account, branch protection only applies to public repos, so it isn't set while the repo is private. Until then, Claude Code never pushes to `main` (CLAUDE.md). Noted 2026-11-29.

**Reading is tuned per craft (noted 2026-11-29, during M3):**

Each craft's documents have their own layouts and quirks. Sewing patterns have yardage rows by fabric width, nap marks, and size guides with ranges or unusual measurement names such as "Seat". Knitting patterns have gauge, needle sizes, yarn weights, and stitch counts per size. Getting AI reading right for a craft takes a loop of testing with real documents and tuning the reading rules, as the M3 early sleeve test did for sewing. A fork for another craft should expect to do the same.

- **Today:** the sewing reading rules are written into the code, in the instructions in `src/core/ai/readPatternSleeve.ts`. They mix general rules, such as copying what's printed and never converting, with sewing-specific ones, such as fabric widths starting each yardage row. The chart shapes come from `attribute_definitions` (ARCH-2).
- **How to test a craft's reading:** run a preview with the preview-only test pages (`/test/sleeve` for photos, `/test/website` for pattern websites, and `/test/find` for finding a pattern's website, for sewing). Read a handful of real documents, compare each read with the original, note whole-chart mistakes and single wrong entries, and adjust the rules until they hold up. Keep the documents themselves out of the repo (OSS-3).
- **Planned for M8 (decided 2026-11-29 by the product owner):** the reader keeps being tuned in code during the alpha, where a fix is a small tested change. In M8, split the sewing-specific rules into their own file, such as `src/core/ai/crafts/sewing.ts`, leaving the general rules in the shared reader, and write the build-your-own guide around that file. Moving the rules into the collection type's data waits until a real second craft shows what shape they should take. Moving only the instructions wouldn't make a fork data-only anyway: the answer's shape, its checks, the spot check, and the chart screens are built around sewing too.
- **Build-your-own guide (OSS-7):** add a section on tuning reading for a new craft, using these steps.

## 14. Ways of working

- **Repo:** `/docs/requirements.md`, `/docs/architecture.md`, and `/docs/decisions/`, with one short decision record per major choice.
- **Claude Code instructions:** a `CLAUDE.md` file listing the stack, coding conventions, the naming rule, the module rules, and the current milestone.
- **CLAUDE.md module rules:**
  - "Core code lives in `src/core` and never imports from `src/modules`."
  - "Add-on code lives in `src/modules/<key>`. It may use core code and connects to core screens only through the extension registry."
  - "Core tables never reference add-on tables. Add-on migrations stay separate from core migrations."
  - "Every add-on server route checks the account's add-on flag."
- **Your role:** you decide scope and design, review each change, and test on your phone. Claude Code writes most of the code.
- **Two environments:** stash-dev for testing, and stash-live for your real stash.
- **Tests:** automated tests for the units, size, and match modules, using the requirements' acceptance examples. Add one test that runs the core with the add-on off.
- **Open source from the start:** follow the "Keep true from now on" rules in Section 13, so the release needs no cleanup.

## 15. Open questions

- What is the product name? Decided 2026-11-29 by the product owner: OnHand (decision 0017). Check USPTO trademarks and domain availability before buying the domain, before the beta.
- How often does an iPhone home screen app ask again for microphone permission? Test in M2.
- How accurately does Claude read whole yardage charts from sleeve photos? Test before M3.
- Which pattern websites can be read through web fetch, and where does each put its charts? Tested in M3b on 2026-12-07 by the product owner, on the preview's `/test/website` page:

  | Site | Charts | Result |
  |---|---|---|
  | Seamwork | Linked PDF, imperial and metric, sizes 00–16 and 12–30 | Works. Each entry keeps its size range, and the charts show one table per range (#68). |
  | Closet Core | Page or linked PDF | Works. "Full bust" and "Hips" now match (measurement name list). |
  | Helen's Closet | Linked PDF, also linked from an older address. The inch chart is printed again as a "Choosing a size" example. | Works, after reading the PDF once and the example once. Search links from the shop are about 700 characters and are shortened. The Elliot chart prints "36-35" for hips at 4-6, a typo the checks flag. |
  | Sew Over It | Images in the product photo gallery: body measurements and finished garment in inches, fabric in metres with widths in cm | Works, from the chart pictures in the gallery (#66). |
  | Sew House Seven | Images on the page. Yardage is given per size group, such as 00-6, with optional facings, interfacing in inches, and a line under the chart | Works, from the chart pictures (#66). Each size group is split into its sizes. |
  | Ose Patterns | Images on the page. One image can hold French, English cm and English inch tables, with EUR, US and UK sizes, decimal commas, and a "(in CM)" heading over amounts in metres | Works from the English pages (`/en`) and the chart pictures (#66). The French pages read in French. Text isn't translated (product owner, 2026-12-07). |
- What do users see as the label for a collection type? "Craft" may read best for makers.
- Which open-source license? Decided 2026-11-29: MIT.
- Does the repo go public after the alpha or after the beta? Decided 2026-11-29: the core after the alpha (M8a), the add-on after the beta (M8b, decision 0017).
- What monthly AI limit should BETA-5 set, and does the $50 budget cover the beta? Answer from the alpha's real costs.
- Should a few sewists try adding items on the alpha before beta accounts are built?

### Decided

- **Web address:** the alpha uses the free Vercel address. The app gets its own domain before the beta.
- **Photo resizing:** the phone resizes photos to about 1600 px on the long side before upload.
- **Module split:** the app is a core inventory app plus a Projects and Matching add-on, turned on per account. Decided in Draft 3.
- **Collection types:** the `crafts` table becomes `collection_types`, so later non-craft inventories fit the same model. Decided in Draft 3.
- **No paid plans:** the app is a personal tool and portfolio project, shared as open source. The add-on flag is set by the product owner, not by plans. Decided in Draft 4 (decision 0009).
- **Add-on in the beta:** beta testers get the Projects and Matching add-on, turned on when their account is created. Decided 2026-11-29 (decision 0009).
- **Beta sign-in:** invite-only, with the same emailed code as the alpha, not email links. Decided in Draft 4 (Section 9, decision 0006).
