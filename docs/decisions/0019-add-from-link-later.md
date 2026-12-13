# 0019. Adding a pattern from a pasted link moves to Later

**Status:** Accepted
**Date:** 2026-12-13

## Context

Decision 0018 planned two ways into a pattern website read in M3b: pasting a link on Add an item, and finding the website from a photo of the pattern (CAP-11). The website read itself is done (#64 to #66).

## Decision

- Starting a pattern from a pasted link on Add an item moves to Later. It's taken out of M3b.
- The website read stays, reached from a photo through `findPatternWebsite` once the user confirms the link (CAP-11).
- Saving the confirmed link with tracking parameters removed, and keeping it when the site can't be read (CAP-7), move into the find-the-website item.

## Why

- The product owner isn't sure the pasted-link entry is needed and will wait until she finds she needs it (2026-12-13).
- Patterns are added with a photo first, and the photo can lead to the website.

## Consequences

- CAP-5 keeps its priority, since a link found from a photo is still read and saved. The pasted-link entry is listed under Planned for later in the requirements.
- The `/test/website` page on previews still reads any pasted link, for testing.
- If the pasted-link entry comes back, it can reuse `readPatternWebsite` and the same review and spot check.
