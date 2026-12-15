# 0022. Add-on panels on Add an item, for matching before saving

**Status:** Accepted
**Date:** 2026-12-15

## Context

MATCH-4 asks for a new fabric or pattern to be matched against the stash before it's saved. Add an item is a core screen, and the core never imports add-on code (ARCH-12). The extension registry had no way for an add-on to show something there, and no way to see the item before it's saved.

## Decision

- The registry gets a new extension point, `addDraftPanel`: a panel on Add an item, shown before Save, for the item types and collection types it names.
- The core shares the unsaved item with these panels through `useDraftItem` (`src/core/extensions/draft.tsx`): its item type, collection type, and details in the shape they're saved in. Details that don't read yet are left out. Nothing is saved.
- Add an item builds the registry on the server and sends each panel as an element of a client component, since component types can't be sent to the browser.
- The Projects and Matching add-on adds one panel, for fabric and patterns. It reads the stash only when the user taps Check against my stash, then matches with the same rules and groups as a saved item's page. Its results don't open the items, so the item being added isn't lost.

## Why

- Add an item stays core, and shows nothing more with the add-on off (MOD-2).
- Matching reuses the match module and result screens as they are.

## Consequences

- Add an item now builds the registry, which reads the account's add-ons, before it shows.
- The panel reads the stash in the browser, with the user's own access (row-level security), rather than through an add-on server route. It's only shown when the add-on is on.
