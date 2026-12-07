# 0018. Read pattern websites through the Claude API's web tools

**Status:** Accepted (product owner, 2026-12-07)
**Date:** 2026-12-07

## Context

Many patterns, especially PDF patterns, have no sleeve with charts. A home-printed cover shows the brand, name, and number, and the yardage and body measurement charts are on the publisher's website, often in a linked "size and fabric chart" PDF. CAP-5 (P2) already asks the app to propose details from a pattern web address. The product owner wants this before the rest of M4 (2026-12-07), and also wants the app to find the website from a photo of the pattern.

A test with Seamwork's Hansie (No. 3185) showed:

- The product page has the name, brand, number, skill level, description, fabric suggestions, interfacing, and size range.
- The charts are in a linked PDF, imperial and metric. The PDF reads cleanly, but plain text extraction turns 1⅝ into "15/8", so the PDF has to be read as a document, not as extracted text.
- A web search for "Seamwork Hansie 3185" finds the right page first. The third result is a different pattern with a similar number ("3185-BONUS"), and search links carry tracking parameters such as `?srsltid=`.
- Seamwork prints sizes 12 to 16 twice, in a 00–16 range and a 12–30 range, with different measurements. Helen's Closet does the same with B-cup and D-cup ranges.

The products the product owner uses most: Seamwork, Sew Over It, Helen's Closet, Sew House Seven, Closet Core, and Ose Patterns.

## Decision

- Reading a website runs through the Claude API's server-side web fetch and web search tools, called only from `src/core/ai/`. The app's own server doesn't fetch pages.
- Two new AI layer functions:
  - `readPatternWebsite(url)` reads the page and any linked size and fabric chart PDFs into the same proposal as `readPatternSleeve`, checked by the same `checkSleeve` code, so the review and spot check are unchanged (CAP-5, CAP-6).
  - `findPatternWebsite(details)` takes the brand, name, and number read from a photo, searches the web, and proposes the publisher's page. It never reads the page until the user confirms the link (CAP-11).
- Web fetch may only fetch addresses the user gave or confirmed, plus the chart PDFs those pages link to. Saved links have tracking parameters removed.
- Only pattern details and web addresses go to the provider. No people or body measurement data (DATA-3).
- Each website read and search adds a row to `ai_jobs`, so it counts toward the monthly AI limit (BETA-5).
- When a website can't be read, the app keeps the link and lets the user continue with photos or by hand (CAP-7).

## Why

- No new dependency, and no scraping code to maintain per site. The provider handles fetching, PDFs, and pages that block simple fetches from a hosting provider.
- Reusing the sleeve proposal and checks means one review screen and one set of consistency checks for both sources.
- Confirming the link before reading it stops a wrong match, such as a similar pattern number, from filling in the wrong charts.

## Consequences

- Adds per-read costs: tokens for the page and PDF, plus a small fee per web search (architecture Section 10).
- The read takes two calls: web fetch first, then the fetched page and PDFs are read with the existing JSON schema. The docs don't say web fetch and structured output work together in one call, and web search citations are known to conflict with structured output (2026-12-07).
- Overlapping size ranges get a size range label on chart entries, only when a chart has two ranges (product owner, 2026-12-07). It applies to sleeve photos too.
- Sites that can't be read are listed in architecture Section 15 as they're found.
- Text read from a website is kept as printed, not translated. For a site in another language, the English version of the page is read when the page links to one, and Ose Patterns is read from its English pages (product owner, 2026-12-07).
