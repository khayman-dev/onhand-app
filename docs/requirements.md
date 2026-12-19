# OnHand Requirements

**Status:** Draft 8 for review

**Priority key:** P1 = needed for the alpha. P2 = next after the core alpha works. Beta = needed for the small beta with friends. Release = needed before the repo goes public. Later = ideas for after version 1, built only if they prove useful.

**Changes from Draft 7:**

- Changed the project goal. The app is for the product owner's own use and serves as a portfolio project. It will not be sold or supported as a commercial product.
- Replaced the GA phase with an open-source release: a public repo that technical makers can fork and adapt.
- Removed the commercial model, free and paid plans, and GA-1 to GA-6.
- Added Open source release requirements (OSS-1 to OSS-6).
- Scoped the beta to a few friends who use the app informally.
- Added success measures for the portfolio.
- Updated open questions. Removed plan limits and add-on pricing. Added license, beta access, and AI costs for testers.
- Beta testers get the Projects and Matching add-on. Updated the phases table and MOD-1.
- Decided beta access: invited testers sign in with an emailed code, not an email link.
- Added OSS-7 (2026-11-29): the build-your-own guide explains how to tune AI reading for a new craft, using the sleeve-reading test as the template. Testing showed sewing patterns need craft-specific reading rules, and knitting and 3D printing patterns will too, so each person adapting the app should test and tune it for their own craft.
- Pattern reading takes up to six photos of the sleeve and/or instructions, and reads finished garment measurements as their own chart. Body and finished measurements can be ranges. Measurement names the app doesn't know are kept as printed (CAP-4, Section 6, 2026-11-29).
- Yardage chart entries record what each amount is for, such as main fabric, contrast, lining, or interfacing, and any nap note (Section 6, 2026-11-29).
- Moved bulk capture to Later (2026-11-29, product owner, decision 0016): CAP-8, CAP-9, CAP-10, and VOICE-10. Each pattern's charts are spot-checked as it's added, so capturing many sleeves first and checking them all afterwards would undo the time saved. Adding items one at a time is enough for the alpha.
- Changed the phases (2026-11-29, product owner, decision 0017): the core is released as open source right after the alpha, then the add-on is built and beta tested, then added to the open source release. Decided the license: MIT.
- Changed CAP-7 (2026-11-29): when pattern photos can't be read, the app asks the user to retake them, with tips. Charts aren't typed in by hand (product owner).
- Added CAP-11 and moved CAP-5 into the plan before M4 (2026-12-07, product owner, decision 0018): the app reads a pattern's website, including its linked size and fabric chart PDFs, and can propose the website from a photo of the pattern. Many PDF patterns have no sleeve with charts.
- Moved adding a pattern from a pasted link to Later (2026-12-13, product owner, decision 0019). The website read stays, reached from a photo through CAP-11, so CAP-5 keeps its priority for links the app proposes and the user confirms.
- Added CAP-12 (2026-12-19, product owner, decision 0023): read a saved pattern's photos again after adding a photo. What's saved comes first.
- Pattern charts with two size ranges that share sizes, such as 00-16 and 12-30, or B cup and D cup ranges, keep each entry's range label, from photos and websites. Charts with one range have no label (Section 6, 2026-12-07, product owner).
- Size rules (Section 7B, 2026-12-13, product owner): tops, coats, jackets, and dresses are picked mainly by bust, and pants, skirts, and shorts by full hip. Dresses also use hip. Waist is adjusted in fitting, so it's a fitting note and never picks the size. High bust counts only when the pattern's chart lists it. Changed the skirt example in Section 8 to match.
- Match rules (Section 7B, 2026-12-15, product owner): a possible match needs at least one thing that fits, such as the fabric type, fiber, construction, weight, or stretch. A fabric with only blanks, or advice that can't be checked, is "not enough details to tell" and is listed apart, closed. Lining, underlining, and interlining suggestions are left out of matching the main fabric for now; matching linings is planned for later.
- Changed CAP-6 (2026-11-29): pattern charts are spot-checked, not reviewed entry by entry. The user confirms one entry per chart plus any entries the app flags. Added two Section 8 examples.
- Changed what a saved item needs (Section 6, 2026-11-29): a name, photo, attribute value, notes, or spoken description text, not only a name or photo, so an item described by voice can be saved without a photo. Items with no name show a title built from their attributes.

---

## 1. Background

Over the years, makers gather supplies, patterns, and tools for their crafts. Sewists call this collection a "stash." Other crafts have their own versions: yarn and needles for knitting and crochet, quilting cottons and batting for quilting, filament and print files for 3D printing, wood and tools for woodworking, and clay and glazes for ceramics. A stash can grow large enough that the maker can't remember everything in it.

Sewing is the first craft the app supports. Sewists gather fabric, patterns, and notions. Fabric ends up in multiple boxes. Zippers, buttons, and other fasteners get mixed with tools in various places. Dozens of patterns become disorganized. Even sorting patterns by clothing type can be hard, such as when one pattern includes both a top and a dress.

The same problem shows up outside of making. Collectors, households, and small online shops also need to record what they have, where it is, and find it quickly. Fast capture, AI reading, and search serve all of them.

## 2. Problem

A maker with a large or disorganized stash can easily forget what they have and where it is. This leads to:

- **Over-purchasing:** Buying supplies, patterns, or tools when they already have something suitable.
- **Under-purchasing:** Leaving a store without a needed item, or making extra trips, because they can't remember what they have.

Makers also plan projects. They need to know which supplies fit a pattern, whether they have enough, and what size to make.

## 3. Goals and scope

### Project goals

1. **A tool I use.** The product owner uses the app for her own sewing stash and projects.
2. **A portfolio project.** The app, its requirements, architecture, and build process show how she takes a product from idea to working software, directing an AI coding agent as the development team.
3. **Shared openly.** The code and docs are public so technical makers can fork the app and adapt it to their own craft.

### Product structure

The app has two parts:

| Part | Purpose | Audience |
|---|---|---|
| Core inventory | Capture, describe, find, and track items. Includes photo and voice capture, AI reading, search, offline search, wishlists, and CSV. | Anyone with an inventory. Makers first. |
| Projects and Matching add-on | Projects, people and measurements, size suggestions, and rule-based matching. | Makers. Turned on per account. |

The core works on its own. The add-on builds on the core and can be turned on or off.

### Product direction

Version 1 supports sewing, released in these phases (order changed 2026-11-29 by the product owner, decision 0017):

| Phase | Audience | Purpose |
|---|---|---|
| Alpha | One user, the product owner | Try the app on a real stash, and test how quick and easy it is to add items. |
| Open source release of the core | Technical makers, and people reviewing the project | Publish the repo with the core inventory app, a guide to running and adapting your own copy, and the add-on as work in progress. Shared as is. |
| Beta | Three to five sewing friends, each with their own account | Once the add-on is built: repeat the alpha's tests of adding items with other people, and gather feedback on the rest of the app. Informal and time-boxed. The add-on is on. |
| Add-on in the open source release | A wider audience | Add the finished Projects and Matching add-on to the public repo, with what the beta taught. |

**Later crafts:** Knitting, crochet, quilting, 3D printing, woodworking, and ceramics. Each new craft adds its own item types, attributes, and matching rules. Forks may add these too.

**Later inventory uses:** Personal collections, home inventories, and small online shops. These use the core with their own collection types. Small shops may need quantity counts, SKUs, cost and price, and store integrations. These need their own requirements.

### Success measures (proposed)

**Alpha:**

- Add a rough item from a phone in under 30 seconds.
- Add a fabric from a photo and a spoken description, including review, in under 1 minute.
- Add a paper pattern from sleeve photos, including review, in under 2 minutes.
- Answer "Do I already have something like this?" in under 1 minute while in a store.
- Find the storage location for any item recorded with a location.
- See a suggested size and the yardage needed for a person and pattern in under 1 minute.
- Add 10 items in a first session.
- Meet the capture times above across a normal week of use.
- Rate adding items as quick and easy.

**Beta:**

- A first-time tester adds 10 items in their first session without help.
- Testers meet the alpha's capture times.
- Most testers rate adding items as quick and easy.
- At least half of testers are still adding or searching items after three weeks.

**Portfolio:**

- The product owner uses the app weekly for her own stash.
- The public repo includes the requirements, architecture, and a build-your-own guide.
- The website case study shows the alpha and beta results with real numbers.

### In scope for version 1

**Core:**

- Stash records for fabric, patterns, interfacing, and notions
- Configurable collection types, item types, and attributes
- Photo capture, voice entry, and pattern import
- AI reading of pattern sleeve photos and spoken descriptions
- Search, photo browsing, inventory status, and cleanup lists
- Wishlists
- A web app for phone and computer, with offline search
- A few user accounts for the beta

**Projects and Matching add-on:**

- Projects
- People, dated body measurements, and size suggestions
- Rule-based matching
- Turning the add-on on or off per account

**Open source release:**

- Public repo with a license, setup guide, and build-your-own guide

### Planned for later

- AI matching and project suggestions
- Matching lining, underlining, and interlining fabric against a pattern's lining suggestions (product owner, 2026-12-15)
- Bulk capture: many items photographed in a row, read in the background, and reviewed later (CAP-8 to CAP-10, VOICE-10)
- Adding a pattern from a pasted link on Add an item (decision 0019)
- Voice entry beyond stash items, such as body measurements
- Native iPhone and Android apps
- Other crafts: knitting, crochet, quilting, 3D printing, woodworking, and ceramics
- Other inventory uses: personal collections, home inventories, and small online shops

## 4. Use cases

The add-on column shows use cases that need the Projects and Matching add-on.

### Planning projects (add-on)

- What fabric do I have for this pattern?
- Do I have enough of that fabric?
- Do I have the notions this pattern needs?
- What patterns can I use with this fabric?
- What supplies did I use on past projects?
- What am I still missing for this project?
- What size should I make for this person, and how much fabric does that size need?
- Are the measurements on this draft project out of date?

### Shopping (core, with matching from the add-on)

- I'm looking at a fabric, pattern, or notion. Do I already have something similar? (core)
- This pattern is new to me. Can I make it from my stash, or what do I need to buy? (add-on)
- I like this item, but I'm not buying it today. Save it to my wishlist. (core)

### Cleaning out (core)

- What have I had for more than x years?
- Which items did I sell, donate, or give away?

### Adding items (core)

- Add a new item quickly with a photo and fill in details later.
- Take a photo of an item, describe it out loud, and let the app fill in the details.
- Add many items in one session, then fill in details later.
- Add a complete item record.
- Add a pattern from a sleeve photo or website.
- Import a list of items from a CSV file.

### Sewing for different people (add-on)

- Record measurements for myself and for other people I sew for.
- Update a measurement when it changes, and keep the earlier values.
- Keep the size and measurements used on each project.

### Building your own copy (open source)

- I'm a technical maker. I want to run my own copy of the app.
- I want to adapt the app to my craft, such as knitting, by changing item types and attributes.

## 5. Definitions

- **Maker:** A person who makes things in one or more crafts.
- **Collection type:** A set of item types, attributes, starting lists, and optional rules for one kind of inventory. Sewing is the first collection type.
- **Craft:** A type of making, such as sewing or knitting. Each craft is a collection type that may also define matching and size rules.
- **Core:** The inventory part of the app: items, capture, voice entry, AI reading, search, wishlists, and CSV.
- **Add-on:** An optional part of the app that builds on the core and can be turned on or off per account.
- **Projects and Matching add-on:** The add-on for projects, people, measurements, size suggestions, and matching.
- **Fork:** A copy of the public repo that someone else runs and changes for their own use.
- **Stash:** A maker's collection of supplies, patterns, and tools. For sewing, this includes fabric, patterns, interfacing, and notions.
- **Notions:** Supplies needed to complete a garment, other than fabric and interfacing. Examples include thread, zippers, buttons, and hook-and-eye closures.
- **Rough record:** An item record with only some attributes completed.
- **Spoken description:** A voice recording in which the user describes an item. The app turns it into text and proposed attribute values.
- **View:** A variation included in a pattern, such as a top or a dress.
- **Yardage chart:** The table on a pattern that lists the amount needed by size, view, and fabric width, for the main fabric and for any contrast, lining, or interfacing.
- **Body measurement chart:** The table on a pattern that lists the body measurements for each size.
- **Consumable:** A stash item that can be used up, in whole or in part, such as fabric or thread. Patterns are reusable.
- **Project:** A planned, current, paused, finished, or abandoned sewing project and its related items.
- **Wishlist item:** A fabric, pattern, or notion the user wants but doesn't own yet.
- **Active stash:** Items with a status of available, or allocated when the add-on is on.
- **Person:** Someone the user sews for, including themselves.
- **Measurement record:** One body measurement for a person, with its value, unit, and date.
- **Measurement snapshot:** The measurements a project uses, copied from a person's records and kept with the project.

## 6. Item and person attributes

This section defines the attributes for sewing, the first collection type. Each later collection type will add its own.

Users may leave attributes blank. A saved item needs an item type and at least one of these: name, photo, an attribute value, notes, or spoken description text. An item with no name shows a title built from some of its attributes, such as "Navy cotton lawn fabric". The attributes used are set per item type.

Any attribute that holds a measurement stores both the value and the unit the user entered.

### All items (core)

| Attribute | Notes |
|---|---|
| Item type | Fabric, pattern, interfacing, thread, zipper, buttons, or other notion |
| Name or description | Free text |
| Storage location | Free text, with previous locations offered for reuse |
| Photos | One or more |
| Inventory status | Core: wishlist, available, used, or removed. The add-on adds allocated. Defaults to available. Patterns use wishlist, available, or removed, plus allocated with the add-on |
| Date acquired | Full date, month and year, or year |
| Notes | Free text |
| Spoken description text | Text of each spoken description recorded for the item |

### Fabric

| Attribute | Notes |
|---|---|
| Fiber | One or more: cotton, linen, wool, silk, nylon, bamboo, polyester, and others |
| Construction | Woven or knit |
| Fabric type | Quilting, muslin, lawn, voile, poplin, jersey, ribbed, gauze, and others |
| Color | One or more |
| Print | Solid, floral, stripe, plaid, and others |
| Yardage | Amount and unit, such as 2 yd or 2 m |
| Width | Amount and unit, such as 45 in or 150 cm |
| % stretch | Number |
| Weight | Light, medium, or heavy, or a measured value with its unit, such as 6 oz or 200 gsm |
| Purchase link | Web address for fabric bought online |

### Pattern

Pattern attributes are core. The charts and recommendations are stored with or without the add-on. The add-on uses them for matching and size suggestions.

| Attribute | Notes |
|---|---|
| Brand | Free text |
| Pattern name | Free text |
| Pattern number | Free text |
| Format | PDF or paper |
| Garment type | One or more: top, pants, skirt, dress, coat, and others |
| Other garment description | One or more free text entries, such as midi-length or winter coat |
| Views | One or more, with optional names or labels |
| Fabric recommendations | One or more options using the fabric attributes |
| Yardage chart | The whole chart from the pattern. Each entry may include amount, unit, fabric width, size, view, what it's for (such as main fabric, contrast, lining, or interfacing), and a nap note (such as with nap). In a chart with two size ranges that share sizes, such as 00-16 and 12-30, each entry also has its range label |
| Body measurement chart | The whole chart from the pattern. Each entry may include size, measurement type, amount or range (such as 84-88 cm), and unit. A measurement name the app doesn't know, such as seat, is kept as printed and never matched to a similar one. In a chart with two size ranges, each entry also has its range label |
| Finished garment measurements | The whole chart from the pattern, if it has one. Each entry may include size, view, measurement (such as finished bust or back length), amount or range, and unit. In a chart with two size ranges, each entry also has its range label |
| Notions required | One or more entries. Each may include notion type, quantity, measurements, and view |
| Sizes | One or more |
| Pattern link | Web address for the pattern's website |

### Interfacing

| Attribute | Notes |
|---|---|
| Application | Fusible or sew-in |
| Construction | Woven, knit, or nonwoven |
| Weight | Light, medium, heavy, or other |
| Color | One or more |
| Yardage | Amount and unit |
| Width | Amount and unit |

### Thread

| Attribute | Notes |
|---|---|
| Color | One or more |
| Fiber | Uses the fabric fiber list |
| Length | Amount and unit |

### Zipper

| Attribute | Notes |
|---|---|
| Color | One or more |
| Material | Metal or plastic |
| Zipper type | Standard, invisible, or jacket |
| Length | Amount and unit |

### Buttons

| Attribute | Notes |
|---|---|
| Color | One or more |
| Quantity | Number in the set |
| Diameter | Amount and unit, such as 1 in, 6 mm, or 1 cm |
| Button type | Plain or shank |
| Number of holes | One, two, or four |

### Other notion

| Attribute | Notes |
|---|---|
| Notion type | Hook-and-eye closure, elastic, or other |
| Color | One or more |
| Quantity | Number or amount |
| Measurements | One or more amounts and units |

### Person (add-on)

| Attribute | Notes |
|---|---|
| Name | Free text. A saved person needs a name |
| Relationship | Self, child, spouse, friend, client, or other |
| Notes | Free text, such as fit preferences |

### Measurement record (add-on)

| Attribute | Notes |
|---|---|
| Measurement type | Bust, high bust, chest, waist, hip, height, inseam, and others |
| Value | Amount and unit, such as 45 in or 114 cm |
| Date measured | Full date. Defaults to the date entered |

## 7A. Core requirements

### Stash records

| ID | Requirement | Priority |
|---|---|---|
| STASH-1 | The app shall store, display, edit, and delete stash items and the attributes in Section 6. | P1 |
| STASH-2 | The app shall allow rough records and let users add details later. | P1 |
| STASH-3 | The app shall provide starting lists for list-based attributes and let users add their own values. | P1 |
| STASH-4 | The app shall let users filter for rough records with a chosen blank attribute, such as storage location. | P2 |
| STASH-5 | The app shall record each separate piece of fabric or interfacing as its own item, including two cuts of the same fabric. | P1 |
| STASH-6 | The app shall store links to pattern websites and online fabric stores. It shall store PDF patterns as links, with no file upload. | P1 |

### Fast capture and import

| ID | Requirement | Priority |
|---|---|---|
| CAP-1 | The app shall let a user take or choose a photo, select an item type, and save a rough record in a few steps. | P1 |
| CAP-2 | The app shall save the photo even if the user adds no other details. | P1 |
| CAP-3 | The app shall let users add multiple photos to an item, including the front and back of a pattern sleeve. | P1 |
| CAP-4 | From photos of a paper pattern's sleeve and/or instructions, up to six, the app shall use AI to propose values for available attributes, including brand, pattern name, number, garment type, sizes, fabric recommendations, the whole yardage chart, the body measurement chart, finished garment measurements, and notions. | P1 |
| CAP-5 | From a pattern web address, the app shall propose available attribute values and save the pattern link. | P2 |
| CAP-6 | The app shall ask the user to review proposed values before saving them. For a pattern's yardage chart, body measurement chart, and finished garment measurements, the review is a spot check: the user confirms or corrects one entry per chart, chosen by the app, plus any entries the app's consistency checks flag. The chart is then saved marked as spot-checked, and the user can view and edit the whole chart later. | P1 |
| CAP-7 | When the app can't read a photo or website, it shall keep the available content and let the user continue manually. For pattern photos, the app asks the user to retake them, with tips on background and lighting. Charts aren't typed in by hand. | P1 |
| CAP-8 | The app shall offer a bulk capture mode. The user selects an item type and takes photos one after another, and the app saves each item as a rough record with no other required steps. | Later |
| CAP-9 | In bulk capture for patterns, the app shall let the user take the front and back of each sleeve as one item. | Later |
| CAP-10 | The app shall read bulk-captured sleeve photos in the background and hold the proposed values in a review list. The user can review them later, and the photos stay saved until then. | Later |
| CAP-11 | From a photo of a pattern, the app shall propose the pattern's website from its brand, name, and number. The user confirms the link before the app reads it, following CAP-5. | P2 |
| CAP-12 | When a photo is added to a saved pattern, the app shall offer to read its photos again. Saved details stay, blank ones are filled in from the read, and details the read gives differently are shown side by side for the user to choose. Charts and lists the pattern doesn't have yet are added, marked not checked yet, for the spot check; saved charts stay as they are. Nothing changes until the user saves. | P2 |

### Voice entry

| ID | Requirement | Priority |
|---|---|---|
| VOICE-1 | After taking or choosing a photo, the app shall let the user record a spoken description of the item. Voice entry shall work for every item type, and the user may also record a description with no photo. | P1 |
| VOICE-2 | The app shall turn the spoken description into text and use AI to propose attribute values from it, such as fiber, fabric type, color, print, yardage, width, weight, storage location, and date acquired. | P1 |
| VOICE-3 | The app shall show the text and the proposed values for review before saving, following CAP-6. The user can correct or remove any value. | P1 |
| VOICE-4 | Details that don't fit an attribute shall go to the item's notes, such as where it was bought or a planned use. | P1 |
| VOICE-5 | The app shall save spoken measurements with the unit the user said. For example, "two and a half yards" is saved as 2.5 yd. | P1 |
| VOICE-6 | The app shall keep the text of each spoken description with the item. It shall delete the audio once the text is saved, and shall not offer audio playback. | P1 |
| VOICE-7 | When a spoken description and a photo read propose different values for the same attribute, the app shall show both and ask the user to choose. | P1 |
| VOICE-8 | If the app can't process a recording, it shall save the photo as a rough record and keep the audio only until the user retries or discards it. The user can try again, record a new description, or type the details. | P1 |
| VOICE-9 | The app shall let users add details to an existing item by voice. Proposed changes are shown for review, and saved values change only after the user accepts. | P2 |
| VOICE-10 | In bulk capture, the app shall let the user record a spoken description after each photo. Proposed values wait in the review list, following CAP-10. | Later |

### CSV import and export

| ID | Requirement | Priority |
|---|---|---|
| CSV-1 | The app shall provide a CSV template for each item type. | P2 |
| CSV-2 | The app shall import valid rows and report any rows that need correction. | P2 |
| CSV-3 | The app shall support multi-value attributes and measurements with units in CSV files. | P2 |
| CSV-4 | The app shall identify possible duplicates and ask the user how to handle them. | P2 |
| CSV-5 | The app shall let the user export stash and wishlist data to CSV. With the add-on on, the export also includes project, person, and measurement data. | P1 |

### Search and browsing

| ID | Requirement | Priority |
|---|---|---|
| SRCH-1 | The app shall support keyword search across item names, attributes, notes, and spoken description text. | P1 |
| SRCH-2 | The app shall let users filter by item type, inventory status, storage location, date acquired, and type-specific attributes. | P1 |
| SRCH-3 | Search results shall show the item's photo, key attributes, status, and storage location. | P1 |
| SRCH-4 | The app shall let users browse a photo grid by item type, including rough records with only a photo, so they can visually check for something similar. | P1 |
| SRCH-5 | When a user filters by an attribute, the app shall offer to include items where that attribute is blank. | P1 |

Examples:

- Find a blue cotton fabric with a print.
- Find a pattern for a midi-length dress.
- Find items acquired more than 5 years ago.
- Scroll through photos of all fabrics to compare them with a fabric in a store.

### Inventory status

| ID | Requirement | Priority |
|---|---|---|
| INV-1 | The app shall let users set a consumable item's status to wishlist, available, used, or removed. Each item has one status at a time. The add-on adds allocated (INV-6). | P1 |
| INV-2 | Removed items shall leave active stash results. With the add-on on, they stay in project history. | P1 |
| INV-3 | The app shall let users record how an item was removed, such as sold, donated, given away, or discarded. | P2 |
| INV-4 | The app shall let users update an item's remaining amount when part of it is used. | P1 |
| INV-5 | Patterns shall stay reusable. Their status shall be wishlist, available, or removed, plus allocated with the add-on. | P1 |

### Wishlist

| ID | Requirement | Priority |
|---|---|---|
| WISH-1 | The app shall let users save a fabric, pattern, interfacing, or notion to a wishlist, using the same attributes and rough record rules as stash items. | P2 |
| WISH-2 | Wishlist items shall stay out of active stash results and match results. Users can view and search them separately. | P2 |
| WISH-3 | When a user buys a wishlist item, the app shall let them move it to the stash, keep its details, and add the amount, date acquired, and storage location. | P2 |

### Units of measure

| ID | Requirement | Priority |
|---|---|---|
| UNIT-1 | The app shall store and display each measurement exactly as the user entered it. | P1 |
| UNIT-2 | The app shall allow mixed units across items, including yards, meters, inches, centimeters, millimeters, oz, and gsm. | P1 |
| UNIT-3 | The app shall accept decimals and common fractions, such as 1.5 yd and 3/8 in. | P1 |

The add-on adds UNIT-4 and UNIT-5 for conversions in matching and size suggestions.

### Web app and mobile use

| ID | Requirement | Priority |
|---|---|---|
| MOB-1 | The app shall be a web app. Users shall be able to complete fast capture, voice entry, and search in a phone browser. With the add-on on, users can also complete matching and project lookup. | P1 |
| MOB-2 | The app shall let users take photos directly from the phone camera. | P1 |
| MOB-3 | Phone screens shall support one-handed use for capture and lookup. | P2 |
| MOB-4 | The user's data shall stay in sync across the user's phone and computer. This includes stash and wishlist data, plus project and measurement data with the add-on on. | P1 |
| MOB-5 | Search shall work offline on a phone, using the most recently synced stash data. It shall show the date of that sync. | P1 |
| MOB-6 | Offline, the app shall show saved search results and the photo grid, including saved photos where available. Capture, voice entry, matching, and edits require a connection. | P1 |
| MOB-7 | The app shall let users record spoken descriptions with the phone's microphone, with a clear control to start and stop recording. | P1 |

### Architecture

| ID | Requirement | Priority |
|---|---|---|
| ARCH-1 | The data model shall separate shared item attributes from collection-type-specific attributes. | P1 |
| ARCH-2 | Collection types, item types, attributes, starting lists, and display labels shall be configurable. | P1 |
| ARCH-3 | Matching and size rules shall be stored separately from the core app logic, so a new craft can define its own rules. | P1 |
| ARCH-4 | The matching service shall allow AI matching to be added later alongside rule-based matching. | P2 |
| ARCH-5 | All user data shall be associated with a user, so accounts can be added later. | P1 |
| ARCH-6 | The photo reading and voice processing services shall be separate from the core app logic, so the AI providers can change later. | P2 |
| ARCH-7 | Voice entry shall use the same attribute definitions as the rest of the app, so a new collection type's attributes work with voice entry without separate setup. | P2 |
| ARCH-8 | Each item shall belong to a collection type, so one user's stash can hold items from several crafts. | P1 |
| ARCH-9 | People and body measurements shall be shared across crafts, so the same measurements can serve sewing and knitting projects. | P2 |
| ARCH-10 | The app shall let users view their stash by collection type or across all collection types. | Later |
| ARCH-11 | The core shall work fully with every add-on turned off. | P1 |
| ARCH-12 | Add-ons shall build on the core. Core code shall not depend on add-on code. | P1 |
| ARCH-13 | A collection type shall be able to describe a non-craft inventory, such as a personal collection or a home inventory, using the same configuration tables. | Later |

### Data protection

| ID | Requirement | Priority |
|---|---|---|
| DATA-1 | The app shall back up all user data and photos. | P1 |
| DATA-2 | The app shall ask the user to confirm before permanently deleting an item or other user record. | P1 |
| DATA-5 | The app shall let a user export their data and delete their account and data. | Beta |
| DATA-6 | The app shall ask for microphone permission only when the user first starts a recording. | P1 |

The add-on adds DATA-3 and DATA-4 for people and body measurements.

### Beta

| ID | Requirement | Priority |
|---|---|---|
| BETA-1 | The app shall support a few user accounts with sign-in. Each user's data shall stay separate. Sign-up is by invitation from the product owner. | Beta |
| BETA-2 | The app shall guide a new user through adding their first items, starting with fast capture. | Beta |
| BETA-3 | The app shall give testers a simple way to send feedback, such as a link to a form. | Beta |
| BETA-4 | With the tester's consent, the app shall record the time and steps to add an item, the number of items added, the share added by voice, and the number of photo reads and voice recordings per user. | Beta |
| BETA-5 | The app shall let the product owner set a monthly limit on photo reads and voice recordings, so AI costs stay within budget. | Beta |

### Open source release

| ID | Requirement | Priority |
|---|---|---|
| OSS-1 | The repo shall include an open-source license. | Release |
| OSS-2 | The repo shall keep API keys and other secrets in environment variables, with an example settings file that lists each one. | Release |
| OSS-3 | The repo shall hold only sample data. Tester data and personal photos stay out of the repo. | Release |
| OSS-4 | The README shall describe what the app does, show screenshots, and explain how to run your own copy, including the outside services and accounts needed. | Release |
| OSS-5 | A build-your-own guide shall explain how to adapt the app to another craft by changing collection types, item types, and attributes, using Claude Code with the repo's CLAUDE.md and /docs. | Release |
| OSS-6 | The README shall state that the app is a personal project shared as is, and that others are welcome to fork and adapt it. | Release |
| OSS-7 | The build-your-own guide shall explain how to tune AI reading for a new craft. Steps: collect 10 to 20 real examples from the craft, run a reading test and record what the AI gets right and wrong, tune the reading prompts and rules, and retest until the results are good enough to trust with review. The guide shall use the sleeve-reading test as the template. Real examples stay out of the repo (OSS-3). | Release |

## 7B. Projects and Matching add-on requirements

### Add-on control

| ID | Requirement | Priority |
|---|---|---|
| MOD-1 | The app shall let the Projects and Matching add-on be turned on or off for each account. It is on for the alpha and the beta. | P1 |
| MOD-2 | With the add-on off, the app shall hide projects, people, measurements, size suggestions, matching, and the allocated status. All core features shall keep working. | P1 |
| MOD-3 | The add-on shall be offered only for collection types that define matching and size rules. Sewing does. | P1 |
| MOD-4 | Turning the add-on off shall keep its data. Turning it back on shall restore it. | P2 |
| MOD-5 | While the add-on is off, allocated items shall appear as available in core screens. | P2 |
| MOD-6 | CSV export and account deletion shall include add-on data whenever it exists, even with the add-on off. | Beta |

### Inventory status (add-on)

| ID | Requirement | Priority |
|---|---|---|
| INV-6 | The add-on shall add the allocated status for items selected in an in-progress or on-hold project. | P1 |
| INV-7 | A pattern may belong to any number of projects at once, and completing a project shall leave the pattern available. | P1 |

### Wishlist (add-on)

| ID | Requirement | Priority |
|---|---|---|
| WISH-4 | The app shall let users add a wishlist item to a project as a planned item. | P2 |
| WISH-5 | After a match on a new item, the app shall offer to save it to the wishlist. | P2 |

### People and measurements

| ID | Requirement | Priority |
|---|---|---|
| MEAS-1 | The app shall let users create a person for themselves and for anyone else they sew for. | P1 |
| MEAS-2 | The app shall let users record dated measurements for each person, and shall provide starting measurement types and let users add their own. | P1 |
| MEAS-3 | A new measurement shall add a new record. The app shall keep earlier records as history and use the most recent record of each type as the person's current measurement. | P1 |
| MEAS-4 | The app shall let users view a person's measurement history. | P2 |

### Size suggestions

| ID | Requirement | Priority |
|---|---|---|
| SIZE-1 | Given a person's measurements and a pattern's body measurement chart, the app shall suggest one or more sizes. | P1 |
| SIZE-2 | The app shall show the reason for each suggestion, including the measurements compared. | P1 |
| SIZE-3 | The app shall treat a suggested size as selected, and shall let the user change it at any time. | P1 |
| SIZE-4 | The app shall show the yardage needed for the selected sizes and views. | P1 |

#### Size rules

- A size fits a measurement when the person's measurement is equal to or less than the chart value, within the tolerance in the Units of measure section.
- When a measurement falls between two sizes, the app suggests the larger size and shows both.
- The measurements that pick the size depend on garment type. Tops, coats, and jackets use bust. Pants, skirts, and shorts use full hip. Dresses use bust and hip. Other garment types use bust, or hip when the chart has no bust. The user can change these rules (2026-12-13, product owner).
- High bust is compared along with bust only when the pattern's body measurement chart lists it. Most charts give bust alone (2026-12-13, product owner).
- Waist is easy to adjust in fitting, so it never picks the size. The app shows the size the waist fits as a fitting note, and the same for hip on tops, coats, and jackets. Other fitting measurements, such as back waist length, never pick a size (2026-12-13, product owner).
- When measurements fit different sizes, the app selects each of those sizes. Yardage then follows the match rule for several sizes.
- If a needed measurement is blank, or the chart has no value for it, the app states what is missing and makes its suggestion from the remaining measurements. If none remain, it makes no suggestion.
- If a measurement is larger than every size on the chart, the app says so and makes no suggestion for that measurement.
- A suggestion is a starting point. It doesn't account for ease, style, or fit preference.

### Projects

| ID | Requirement | Priority |
|---|---|---|
| PROJ-1 | The app shall let users create projects with a name, notes, photos, and related items. | P1 |
| PROJ-2 | Project status options shall be draft, in progress, on hold, completed, and abandoned. | P1 |
| PROJ-3 | A project may include any number of items, including multiple candidate patterns or fabrics. | P1 |
| PROJ-4 | A project may include planned items that are not yet in the stash. | P1 |
| PROJ-5 | The app shall let users record an item's role in a project, such as outer fabric or lining. | P2 |
| PROJ-6 | Moving a project to in progress shall offer to mark selected consumable items as allocated. | P1 |
| PROJ-7 | Moving a project to completed shall offer to mark consumable items as used or update their remaining amounts. | P1 |
| PROJ-8 | Moving a project to abandoned shall offer to return allocated items to available. | P1 |
| PROJ-9 | On hold projects shall keep their allocated items until the user changes them. | P1 |
| PROJ-10 | The app shall let users search and filter projects by status, item, person, and date. | P1 |
| PROJ-11 | For a selected pattern, the app shall list missing fabric, interfacing, and notions as a shopping list. | P2 |
| PROJ-12 | For each pattern in a project, the app shall let the user choose one or more sizes and views from the pattern's whole chart. Each project keeps its own selections, so the same pattern can use different sizes in different projects. | P1 |
| PROJ-13 | The app shall let the user assign a person to each pattern in a project. | P1 |
| PROJ-14 | When a person is assigned, the app shall copy their current measurements and dates into the project as a measurement snapshot, then suggest sizes from it. | P1 |
| PROJ-15 | A project's snapshot shall stay unchanged when the person's measurements change, unless the user chooses to update it. The user may also edit it for that project alone. | P1 |
| PROJ-16 | A draft project shall show an alert when any snapshot measurement is older than a set age, or has no date. The default age is 6 months (proposed), and the user can change it. The app shall repeat the alert when the user moves the project to in progress. | P2 |
| PROJ-17 | When a person has newer measurements than a draft project's snapshot, the app shall offer to update the snapshot. It shall show any resulting change in size and yardage before the user accepts. | P2 |

### Matching

Version 1 uses structured rules. Matching does not use AI.

| ID | Requirement | Priority |
|---|---|---|
| MATCH-1 | Given a pattern in the stash or a newly entered pattern, the app shall find fabrics in the stash that fit its recommendations. | P1 |
| MATCH-2 | Given a fabric in the stash or a newly entered fabric, the app shall find stash patterns that recommend that fabric type. | P1 |
| MATCH-3 | Given a pattern, the app shall compare its notions to the notions in the stash. | P1 |
| MATCH-4 | The app shall let users run a match on a new item without saving it, then choose to save or discard it. | P1 |
| MATCH-5 | The app shall group results as **Match** or **Possible match** and show the reason for each result. | P1 |
| MATCH-6 | The app shall include available and allocated items in results and label allocated items. | P1 |
| MATCH-7 | The app shall leave wishlist, used, and removed items out of results by default. | P1 |
| MATCH-8 | When a user runs a match on a pattern, the app shall let them choose a person. The match then uses the sizes suggested from that person's current measurements, or from the project's snapshot when run from a project. | P1 |

#### Match rules

| Result | Rule |
|---|---|
| Match | Every required attribute has a value, and every value meets the requirement. |
| Possible match | At least one required attribute meets the requirement, and others are blank, or the amount is short. The app states what is blank or how much more is needed. |
| Not enough details to tell | Nothing that's entered meets the requirement or conflicts with it: the attributes are blank, or the pattern's advice can't be checked. Listed apart, closed, with what to add (2026-12-15). |
| Left out | A required attribute has a value that conflicts with the requirement. |

Additional rules:

- A fabric fits a pattern when it meets at least one of the pattern's fabric recommendations.
- For multi-value attributes, one shared value is enough.
- A fabric meets a % stretch recommendation when its stretch is equal to or greater than the recommended amount.
- A fabric meets a weight recommendation when the values match. Light, medium, and heavy compare only with each other. Oz and gsm convert between each other.
- If a weight comparison crosses between a label and a measured value, the app returns a possible match and states the two values.
- The app uses the yardage entry for the fabric's width and for the size and view selected in the project or match.
- When the user selects several sizes, the app uses the largest amount required and shows the amount for each size.
- When the user selects no size, the app shows the range across the chart and returns a possible match if the fabric covers only part of that range.
- If no yardage entry fits the fabric's width, the app marks the amount as unknown and returns a possible match.
- Color and print inform the user. They do not affect a match unless the user filters by them.
- Only the main fabric is matched. Lining, underlining, and interlining suggestions are left out for now (2026-12-15).

### Units of measure (add-on)

| ID | Requirement | Priority |
|---|---|---|
| UNIT-4 | The app shall convert units only for matching and size suggestions, and shall leave saved values unchanged. | P1 |
| UNIT-5 | Measurements with no unit shall stay valid and shall return a possible match when compared. | P1 |

Proposed matching tolerances:

| Measurement | Rule |
|---|---|
| Fabric or interfacing amount | Available amount must be equal to or greater than the required amount |
| Fabric or interfacing width | Within 2 in (5 cm) |
| Button diameter | Within 1 mm |
| Fabric weight in oz or gsm | Within 10% |
| Zipper length | Equal to or longer than the required length |
| Body measurement against a size chart | Up to 1/4 in (6 mm) over the chart value still fits that size |

Common fabric widths, for reference:

| Width | Common uses |
|---|---|
| 44 to 45 in | Quilting cottons, calicos, and many basic craft or apparel fabrics |
| 54 in | Home decor, drapery, and upholstery fabrics |
| 58 to 60 in | Apparel fabrics, knits, fleece, and wider dress materials |
| 90 to 118 in | Extra-wide backings and seamless event decor fabrics, such as wide quilt backings or flame-retardant voile |

### Data protection (add-on)

| ID | Requirement | Priority |
|---|---|---|
| DATA-3 | The app shall leave people and body measurements out of data sent to the photo reading and voice processing services. | P1 |
| DATA-4 | People and body measurements, including those of children, shall be private to the account that entered them. | Beta |

## 8. Acceptance examples

### Core

| Scenario | Expected result |
|---|---|
| User enters two cuts of the same fabric. | The app keeps two records, each with its own yardage and status. |
| User has no connection in a store. | Search and the photo grid work on the last synced data and show the sync date. |
| User saves a fabric photo with no other details. | Rough record is saved with status set to available. |
| User photographs a fabric and says, "About two and a half yards of navy cotton lawn, 44 inches wide. Bought it in 2023. It's in the blue bin in the closet." | The app proposes fiber cotton, fabric type lawn, color navy, yardage 2.5 yd, width 44 in, date acquired 2023, and storage location "blue bin in the closet." Values are saved only after review. |
| User says a fabric is "about two meters." | Yardage is proposed as 2 m and displays as 2 m. |
| User says, "I bought this for a summer dress." | The detail is proposed as a note. |
| Sleeve photos show sizes 6 to 22. The spoken description says sizes 6 to 24. | The app shows both values and asks the user to choose. |
| A recording can't be processed, such as in a noisy store. | The photo is saved as a rough record. The user can try again, record a new description, or type the details. |
| User searches for "summer dress" after saying it in a spoken description. | The item appears in results. |
| User searches for items acquired more than 5 years ago. | Results include items with a matching date. Items with no date appear only when the user chooses to include them. |
| User photographs 20 pattern sleeves in bulk capture (Later, CAP-8 to CAP-10). | The app saves 20 rough records. Proposed values wait in a review list and are saved only after review. |
| A sleeve's yardage chart is read with 12 sizes and 3 views. | The user confirms one entry chosen by the app, such as size 14, view A, 45 in fabric. The chart is saved marked as spot-checked. |
| A read yardage chart has an amount that drops as sizes go up. | The app flags that entry for the user to check, along with its one chosen entry. |
| A size guide gives bust 84-88 cm for size S. | The entry keeps the range 84 to 88 cm and the text printed. |
| A size guide lists "Seat" as a measurement. | The app keeps "Seat" as printed, doesn't treat it as hip, and asks the user to check what it means. |
| User checks for similar fabric in a store. Some fabrics have only a photo. | The photo grid includes those fabrics. |
| User saves a pattern to the wishlist, then buys it. | The pattern stays out of stash results until moved. Its details carry over, and its status becomes available. |
| User uses up a fabric with the add-on off. | The user sets the fabric to used, and it leaves active stash results. |
| Account has the add-on off. | Projects, people, measurements, matching, and the allocated status are hidden. Capture, voice entry, search, wishlist, and CSV export all work. |
| Beta testers reach the monthly AI limit. | Photo reads and voice recordings pause with a clear message. Manual entry, search, and existing data keep working. |
| A technical maker clones the public repo. | They can follow the README to run their own copy with their own API keys and sample data. |

### Projects and Matching add-on

| Scenario | Expected result |
|---|---|
| Fabric has 2 m. Pattern requires 2 yd. | Match. Fabric still displays 2 m. |
| Fabric has 2 yd. Pattern requires 2 m. | Possible match. The app shows the shortfall in the pattern's unit. |
| Fabric is 150 cm wide. Pattern lists yardage for 60 in width. | The app uses the 60 in yardage entry. |
| Fabric is 58 in wide. Pattern lists yardage for 60 in width. | The app uses the 60 in yardage entry. |
| Pattern calls for 1 cm buttons. Stash has 10 mm buttons. | Button diameter matches. Stash item still displays 10 mm. |
| Fabric has no width recorded. | Possible match, with width listed as missing. |
| Pattern spans sizes 6 to 30. Project selects sizes 12 and 14. | The app stores the whole chart on the pattern and uses the 12 and 14 entries for the project. Match uses the larger amount. |
| User completes a project that used a pattern and a fabric. | The pattern stays available. The app offers to mark the fabric as used or update its remaining amount. |
| Fabric weight is 200 gsm. Pattern recommends 6 oz fabric. | Weight matches, since 6 oz per square yard is about 203 gsm. Saved values stay as entered. |
| Fabric weight is medium. Pattern recommends 6 oz fabric. | Possible match, with both values shown. |
| User donates an item used in a completed project. | Item leaves active stash results and stays in the project history. |
| Chart lists hip 44 in for size 18 and hip 46 in for size 20. Last year's project used a 44 in hip. User's hip is now 45 in. | A new project suggests size 20 from the 45 in hip. Last year's project still shows the 44 in hip and size 18. |
| Same pattern is used for two people. | Each project keeps its own person, snapshot, size, and yardage. |
| User's hip is recorded as 112 cm. Chart lists hip 44 in for a size. | That size fits, since 44 in is about 111.8 cm and the difference is within tolerance. The record still displays 112 cm. |
| Bust fits size 12 and hip fits size 14 on a dress pattern. | The app selects sizes 12 and 14, states why, and uses the larger yardage. |
| Skirt pattern, with waist and hip recorded but no bust. | The app suggests a size from hip, shows the size the waist fits as a fitting note, and doesn't report bust as missing. |
| Pattern has no body measurement chart. | The app makes no suggestion, states that the chart is missing, and lets the user choose a size. |
| Draft project has a hip measurement dated 8 months ago, using the default age. | The project shows an alert with the measurement's date. |
| User records a newer hip measurement while a draft project uses an older one. | The app offers to update the snapshot and shows any change in size and yardage first. |
| Project is completed, and the person's measurements change later. | The project's snapshot and sizes stay unchanged. |
| User turns the add-on off while a fabric is allocated, then back on. | The fabric shows as available while the add-on is off. Turning it back on restores the project and the allocated status. |

## 9. Use case coverage

| Use case | Part | Requirements |
|---|---|---|
| Check an item while shopping | Core | MOB-1, MOB-5, MOB-6, SRCH-4 |
| Save an item to buy later | Core | WISH-1 to WISH-3 |
| Clean out older items | Core | SRCH-2, SRCH-5, INV-1 to INV-3 |
| Add items quickly | Core | CAP-1 to CAP-7, CAP-11, VOICE-1 to VOICE-9, MOB-7. Bulk capture (CAP-8 to CAP-10, VOICE-10) is Later. |
| Import a list | Core | CSV-1 to CSV-4 |
| Test adding items with sewists | Core | BETA-1 to BETA-5 |
| Run and adapt your own copy | Open source | OSS-1 to OSS-7, ARCH-2, ARCH-3, ARCH-6 |
| Fabric for a pattern | Add-on | MATCH-1, MATCH-4 to MATCH-8 |
| Enough fabric | Add-on | MATCH rules, SIZE-1 to SIZE-4, PROJ-12, UNIT-4 |
| Notions for a pattern | Add-on | MATCH-3, PROJ-11 |
| Patterns for a fabric | Add-on | MATCH-2, MATCH-4 to MATCH-7 |
| Can I make a new pattern from my stash | Add-on | MATCH-4, MATCH-8, WISH-5 |
| Supplies from past projects | Add-on | PROJ-1, PROJ-10 |
| Choose a size for a person | Add-on | MEAS-1 to MEAS-3, SIZE-1 to SIZE-4, PROJ-13, PROJ-14 |
| Check for old measurements | Add-on | PROJ-16, PROJ-17 |
| Keep sizes for each project and person | Add-on | PROJ-12 to PROJ-15 |

## 10. Open questions

- **License (decided 2026-11-29):** MIT.
- **Beta access (decided):** The product owner invites each tester, and testers sign in with an emailed code, as in the alpha. Email links aren't used, since a link opens in Safari and the home screen app stays signed out (architecture Section 9, decision 0006).
- **AI costs during the beta:** Does the ~$50/month budget cover three to five testers? What monthly limit should BETA-5 set?
- **Release timing (decided 2026-11-29):** the core goes public after the alpha. The add-on joins it after the beta (decision 0017).
- **User-facing label:** What do users call a collection type in the app? For makers, "craft" may read best.
- **Capture testing:** Should a few sewists try adding items on the alpha before beta accounts are built?
- **PDF patterns:** Should the app keep links only, or store PDF files?
- **Default values:** Are the 6-month measurement age and the 1/4 in size tolerance right?
