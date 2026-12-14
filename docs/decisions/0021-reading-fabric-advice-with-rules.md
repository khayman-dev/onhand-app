# 0021. Read a pattern's fabric advice and notions from its wording, with rules

**Status:** Accepted
**Date:** 2026-12-14

## Context

Matching (MATCH-1, MATCH-3) compares a fabric's type, fiber, construction, stretch, and weight with what the pattern suggests, and the stash's notions with what it needs. Decision 0007 planned fabric recommendations and required notions as structured attributes with those fields. Pattern reading saves them as the sleeve's wording instead, one note per view, such as "Wool crepe, gabardine" or "22 in zipper, six 5/8 in buttons". Every pattern already saved is like this.

## Decision

- The match module reads the saved wording with rules, each time it matches (product owner, 2026-12-14). It finds the words of the fiber, construction, fabric type, and fabric weight lists, by label or other name, and amounts with units, such as 25% stretch, 6 oz, or a 22 in zipper.
- A note that lists several fabrics gives one for each, and a fabric fits when it meets any of them (match rules). A stretch, weight, or construction said once, such as "Lightweight wovens: lawn, voile", applies to each.
- Wording the rules can't place is kept, and the match says it couldn't check it, which makes the result a possible match.
- Nothing is saved: the pattern keeps the wording as read. Matching stays rule-based, with no AI (Section 7B).

## Why

- It works on every pattern already saved, with no re-reading and nothing new to review.
- The words come from the lists, with their other names, so adding a fabric type or another name to a list improves matching with no code change (ARCH-3).

## Consequences

- Unusual wording, such as "something drapey", can't be checked, and fabric types not in the list are missed until they're added to it.
- If pattern reading later returns the fields separately, for review like the charts, the match module can use those first and fall back to the wording.
