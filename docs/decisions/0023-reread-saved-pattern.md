# 0023. Reading a saved pattern's photos again

**Status:** Accepted
**Date:** 2026-12-19

## Context

During Alpha 2 the product owner asked for a way to read a pattern's photos again after adding a photo to it, such as a clearer photo of a chart. Photos were only read on Add an item. A saved pattern may have details and charts the user has already corrected or checked, so a new read can't simply replace them (CAP-6, UNIT-1).

## Decision

The product owner chose these on 2026-12-19 (CAP-12):

- The edit screen offers "Read again with these photos" once a photo is added to a pattern. It reads all the pattern's photos, up to six.
- Saved details stay. Blank details are filled in from the read, and details the read gives differently are shown side by side, with the saved value chosen until the user picks the new read.
- Charts and lists the pattern doesn't have yet are added on Save, marked not checked yet, so the item screen offers the spot check (decision 0014). Saved charts and lists stay as they are.
- The website isn't searched again. That stays on Add an item (CAP-11).

## Why

- What the user saved, checked, or corrected is never overwritten without a choice.
- It reuses the read, the "Choose one" panel, and the saved-chart spot check as they are.

## Consequences

- A saved chart that reads differently in a new photo isn't replaced. To change it, the user edits the chart on a computer.
- A list that's saved, such as notions, isn't merged with a new read's list.
- Each re-read is a photo read, counted toward the account's AI use like any other.
