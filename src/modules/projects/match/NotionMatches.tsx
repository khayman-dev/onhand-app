"use client";

import { useMemo } from "react";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import type { NotionNeed } from "@/modules/projects/rules/advice";
import type { MatchRules } from "@/modules/projects/rules/match";
import type { Selection } from "@/modules/projects/rules/yardage";
import { LeftOut, MatchGroup } from "./MatchRows";
import { notionResults, type Candidate } from "./results";

/**
 * The notions in the stash for a pattern, one list for each notion it
 * needs, for the views chosen (MATCH-3), grouped as Match and Possible match
 * with the reasons for each (MATCH-5). Allocated notions are labelled, and
 * wishlist, used, and removed ones aren't shown (MATCH-6, MATCH-7).
 */
export function NotionMatches({
  needs,
  items,
  yardage,
  sizeOrder,
  rules,
  selection,
  views,
  backHref,
  linked = true,
}: {
  needs: NotionNeed[];
  items: Candidate[];
  yardage: YardageEntry[];
  sizeOrder: string[];
  rules: MatchRules;
  selection: Selection | null;
  views: string[];
  backHref: string;
  /** Whether each item opens its page. */
  linked?: boolean;
}) {
  const results = useMemo(
    () => notionResults(needs, items, { yardage, sizeOrder, selection, views }, rules),
    [needs, items, yardage, sizeOrder, selection, views, rules],
  );

  return (
    <section className="flex flex-col gap-3 border-t border-line-soft pt-4">
      <h2 className="text-label text-muted">Notions in your stash</h2>
      {needs.length === 0 ? (
        <p className="text-small">This pattern has no notions saved.</p>
      ) : results.length === 0 ? (
        <p className="text-small">The pattern lists no notions for these views.</p>
      ) : (
        results.map(({ need, results: r }, i) => (
          <div key={i} className="flex flex-col gap-1">
            <h3 className="text-body font-semibold">
              {need.text.charAt(0).toUpperCase() + need.text.slice(1)}
              {need.view && <span className="font-normal text-muted"> · View {need.view}</span>}
            </h3>
            {r.match.length + r.possible.length === 0 && <p className="text-small text-muted">None in your stash.</p>}
            <MatchGroup small title="Match" rows={r.match} backHref={backHref} linked={linked} />
            <MatchGroup small title="Possible match" rows={r.possible} backHref={backHref} linked={linked} />
            <LeftOut rows={r.leftOut} what={["doesn't", "don't"]} backHref={backHref} linked={linked} />
          </div>
        ))
      )}
    </section>
  );
}
