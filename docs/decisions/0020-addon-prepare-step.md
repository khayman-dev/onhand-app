# 0020. Add-ons read what they need before they register

**Status:** Accepted
**Date:** 2026-12-13

## Context

MOD-3 says the Projects and Matching add-on is offered only for collection types that define matching and size rules. Which collection types have them is data, in `rule_sets`, so the add-on can't know at build time. Until now an add-on's `register` step ran with nothing but the extension points, so the add-on had no way to limit what it adds.

## Decision

- An add-on may have a `prepare(supabase)` step. The app shell runs it, only for add-ons the account has on, before registering. Its result is passed to `register(points, prepared)`.
- Item actions can name the collection types they apply to (`collectionTypeIds`). The item screen asks for actions by item type and collection type.
- The Projects and Matching add-on's prepare step reads which collection types have both `size` and `match` rule sets. With none, it registers nothing. Its actions apply only to those collection types.
- Add-on screens check the same thing, so they can't be reached by address for a collection type without rules, or when no collection type has them.

## Why

- The rules stay in data (ARCH-3), so a new craft gets the add-on by adding its rules, with no code change.
- The core still knows nothing about the add-on's tables: the prepare step is add-on code, and the core only passes its result along (ARCH-12).

## Consequences

- One more small query each time the registry loads, when the add-on is on.
- With nothing read, such as in a test that doesn't pass a prepare result, the add-on adds nothing rather than everything.
