"use client";

import { useMemo } from "react";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import type { AdviceLists, FabricAdvice } from "@/modules/projects/rules/advice";
import type { MatchRules } from "@/modules/projects/rules/match";
import type { Selection } from "@/modules/projects/rules/yardage";
import { listText } from "@/modules/projects/sizes/explain";
import { LeftOut, MatchGroup, Unclear } from "./MatchRows";
import { fabricResults, type Candidate } from "./results";

/**
 * The fabric in the stash for a pattern, for the sizes and views chosen
 * (MATCH-1, MATCH-8), grouped as Match and Possible match with the reasons
 * for each (MATCH-5). Allocated fabric is labelled, and wishlist, used, and
 * removed fabric isn't shown (MATCH-6, MATCH-7). Fabric that's left out is
 * counted, and can be opened to see why.
 */
export function FabricMatches({
  fabrics,
  advice,
  yardage,
  sizeOrder,
  rules,
  lists,
  selection,
  views,
  backHref,
  linked = true,
}: {
  fabrics: Candidate[];
  advice: FabricAdvice[];
  yardage: YardageEntry[];
  sizeOrder: string[];
  rules: MatchRules;
  lists: AdviceLists;
  selection: Selection | null;
  views: string[];
  /** Where an item's page goes back to. */
  backHref: string;
  /** Whether each item opens its page. */
  linked?: boolean;
}) {
  const results = useMemo(
    () => fabricResults(fabrics, { advice, yardage, sizeOrder, selection, views }, rules, lists),
    [fabrics, advice, yardage, sizeOrder, selection, views, rules, lists],
  );
  const sizes = [...new Set((selection?.all ?? []).flatMap((s) => s.sizes))];
  const forText = [
    sizes.length > 0 ? `size ${listText(sizes)}` : "every size on the chart",
    views.length > 0 ? `view ${listText(views)}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const none = results.match.length + results.possible.length === 0;

  return (
    <section className="flex flex-col gap-3 border-t border-line-soft pt-4">
      <div>
        <h2 className="text-label text-muted">Fabric in your stash</h2>
        <p className="text-caption text-subtle">For {forText}.</p>
      </div>
      {none && <p className="text-small">No fabric in your stash fits this pattern.</p>}
      <MatchGroup title="Match" rows={results.match} backHref={backHref} linked={linked} />
      <MatchGroup title="Possible match" rows={results.possible} backHref={backHref} linked={linked} />
      <Unclear
        rows={results.unclear}
        what={["fabric", "fabrics"]}
        hint={advice.length === 0 ? "The pattern has no fabric suggestions saved to check against." : "Add a fabric type, fiber, or construction to these fabrics to check them."}
        backHref={backHref}
        linked={linked}
      />
      <LeftOut rows={results.leftOut} what={["fabric doesn't", "fabrics don't"]} backHref={backHref} linked={linked} />
    </section>
  );
}
