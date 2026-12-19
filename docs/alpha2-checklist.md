# Alpha 2: trying every feature on the real stash

The product owner uses every feature on the live app (`stash-live`) with her real stash before anyone else tries it (product owner, 2026-12-15). Everything through M5 is live: every migration has run on stash-live, and production deploys each merged pull request.

**How to report:** send a screenshot and a line about what's wrong or odd. Each fix is its own small pull request, tested on the preview, then live once merged. Tick each line below once it works.

**Your data is safe to try things with:** stash-live has daily backups (Pro plan). Deleting an item, a project, or a person can't be undone in the app, so try deleting on a test item you add for the purpose.

## Signing in and the home screen app

- [ ] Open the app from the iPhone home screen and sign in with the emailed code.
- [ ] The app updates itself after a change goes live (open it, close it, open it again).

## Adding items (core)

- [ ] Choose the item type first, then take or choose one or more photos, and save with nothing else (a rough record).
- [ ] Describe an item by voice, review the proposed details, correct one, and save.
- [ ] Add your own value to a list while reviewing, such as a new fabric type.
- [ ] A pattern: photograph the sleeve front and back, read it, and spot-check the charts it asks about.
- [ ] A pattern whose photos can't be read: the app asks you to retake them, with tips.
- [ ] A pattern's website: let the app find it from the photos, confirm the page, and choose between photo and website values where they differ.
- [ ] A pattern described by voice and read from photos, choosing between values that disagree.
- [ ] Add another right after saving.

## Items and the stash (core)

- [ ] An item's page: details, photos, what you said, and its status.
- [ ] Edit an item's details, add and remove photos, and change its status.
- [ ] Add a photo to a saved pattern and read it again: blank details are filled in, differences are yours to choose, and new charts are spot-checked on the pattern's page (CAP-12).
- [ ] A pattern's charts: view them and correct an entry.
- [ ] Delete a test item.
- [ ] Stash search: words such as "blue cotton", the item type buttons, and the filters for status, location, date acquired, and details such as fiber.
- [ ] Grid and list views.

## People and sizes (add-on)

- [ ] Add a person. A second person with the same name is refused.
- [ ] Record a set of measurements on one day, then correct one and delete one.
- [ ] On a pattern, Sizes for a person: choose the views first, then the person. Check the suggested size, the chart around it, the waist note, and the yardage for the size and views chosen.
- [ ] A wardrobe pattern with tops and pants: each garment gets its own size.

## Projects (add-on)

- [ ] Add a project with a name, notes, and status. Change it, then delete a test project.
- [ ] Add photos with descriptions, such as Inspiration or Finished garment. The first is the project's picture in the list.
- [ ] Add stash items and planned items, then remove one.
- [ ] Move a project to In progress and mark its fabric and notions allocated. They stay in the stash, labelled Allocated.
- [ ] Move one to Completed and mark items used or update what's left; to Abandoned and return items to available; to On hold and keep them.
- [ ] A pattern in a project: choose the person and the sizes and views. The measurement snapshot is kept, can be edited for this project alone, and can be updated from the person's current measurements.
- [ ] Projects search: words such as a project's name or a fabric in it, and the filters for status, who it's for, and the year.

## Matching (add-on)

- [ ] On a pattern, Match with my stash: the fabric and notions that fit, for the views and sizes chosen, with the reasons.
- [ ] The same from a pattern in a project, using its snapshot and sizes.
- [ ] On a fabric, Patterns for this fabric.
- [ ] On Add an item, Check against my stash before saving, for a fabric and for a pattern.
- [ ] Items with too few details are under "not enough details to tell", and lining suggestions aren't matched.
- [ ] Wishlist, used, and removed items never appear in results; allocated ones are labelled.

## Not built yet

Offline search and CSV export (M6), and everything for other people: invitations, the first-run guide, the feedback link, and the monthly AI limit (M7).
