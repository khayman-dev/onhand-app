# Decision records

One short record per major choice. Number them in order. Never edit an accepted record's decision. To change it, add a new record that replaces it and set the old one's status to "Replaced by 00XX."

| # | Decision | Status |
|---|---|---|
| [0001](0001-naming-and-code-name.md) | Product name in one brand config file, internal code name `stash` | Accepted |
| [0002](0002-speech-to-text-provider.md) | OpenAI for speech to text, Claude for reading photos and text | Accepted, folder replaced by 0012 |
| [0003](0003-web-address.md) | Free Vercel address for the alpha, own domain before the beta | Accepted |
| [0004](0004-photo-resizing.md) | Resize photos on the phone before upload | Accepted |
| [0005](0005-hand-written-service-worker.md) | Hand-written service worker, no library | Accepted |
| [0006](0006-email-code-sign-in.md) | Sign in with an emailed code, not a link | Accepted |
| [0007](0007-configuration-tables.md) | Shared configuration tables, with per-user list values and rules | Accepted, partly replaced by 0008 |
| [0008](0008-core-and-projects-add-on.md) | Core inventory app plus a Projects and Matching add-on | Accepted, partly replaced by 0009 |
| [0009](0009-personal-and-open-source-project.md) | Personal tool and open-source project, with no paid plans | Accepted |
| [0010](0010-design-values-in-theme-file.md) | Design values in one theme file, used through named Tailwind classes | Accepted |
| [0011](0011-home-screen-app-updates-itself.md) | The home screen app checks for a newer version and reloads | Accepted |
| [0012](0012-ai-service-layer.md) | AI service layer in core, with the official SDKs and one model file | Accepted |
| [0013](0013-item-titles-from-details.md) | Unnamed items show a title built from details chosen in data | Accepted |
| [0014](0014-spot-check-pattern-charts.md) | Pattern charts are spot-checked, with automatic consistency checks | Accepted, extended by 0015 |
| [0015](0015-finished-measurements-and-chart-ranges.md) | Finished garment measurements chart, chart ranges, and printed measurement names | Accepted |
| [0016](0016-bulk-capture-later.md) | Bulk capture moves to Later | Accepted |
| [0017](0017-open-source-core-after-alpha.md) | Open-source the core after the alpha, and the add-on after the beta | Accepted |
| [0018](0018-pattern-websites.md) | Read pattern websites through the Claude API's web tools | Accepted |
| [0019](0019-add-from-link-later.md) | Adding a pattern from a pasted link moves to Later | Accepted |
| [0020](0020-addon-prepare-step.md) | Add-ons read what they need before they register, so they can be offered only where they have rules | Accepted |
| [0021](0021-reading-fabric-advice-with-rules.md) | Matching reads a pattern's fabric advice and notions from the saved wording, with rules | Accepted |
| [0022](0022-add-on-panels-on-add-an-item.md) | Add-ons can show a panel on Add an item, before Save, which sees the unsaved item | Accepted |

## Template

```markdown
# 00XX. Title

**Status:** Proposed, Accepted, or Replaced by 00XX
**Date:** YYYY-MM-DD

## Context
What problem or question led to this choice.

## Decision
What we chose.

## Why
The main reasons.

## Consequences
What this makes easier, what it costs, and what to watch.
```
