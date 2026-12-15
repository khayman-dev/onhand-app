"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { PhotoTile } from "@/components/PhotoTile";
import type { AdviceLists, FabricAdvice } from "@/modules/projects/rules/advice";
import type { MatchRules, Reason } from "@/modules/projects/rules/match";
import type { Selection } from "@/modules/projects/rules/yardage";
import { listText } from "@/modules/projects/sizes/explain";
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
      <Group title="Match" rows={results.match} backHref={backHref} />
      <Group title="Possible match" rows={results.possible} backHref={backHref} />
      {results.leftOut.length > 0 && (
        <details className="text-small">
          <summary className="cursor-pointer text-muted">
            {results.leftOut.length} {results.leftOut.length === 1 ? "fabric doesn't" : "fabrics don't"} fit
          </summary>
          <div className="mt-2">
            <Group title={null} rows={results.leftOut} backHref={backHref} />
          </div>
        </details>
      )}
    </section>
  );
}

function Group({
  title,
  rows,
  backHref,
}: {
  title: string | null;
  rows: { item: Candidate; match: { reasons: Reason[] } }[];
  backHref: string;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {title && (
        <h3 className="text-body font-semibold">
          {title} <span className="font-normal text-muted">({rows.length})</span>
        </h3>
      )}
      <ul className="flex flex-col">
        {rows.map(({ item, match }) => (
          <li key={item.id} className="border-t border-line-soft py-2">
            <Link href={`/items/${item.id}?from=${encodeURIComponent(backHref)}`} className="flex gap-3">
              <span className="w-12 shrink-0">
                <PhotoTile src={item.thumbnailUrl} alt="" corners="small" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body">
                  {item.title}
                  {item.status === "allocated" && <span className="text-small text-muted"> · Allocated</span>}
                </span>
                <ReasonList reasons={match.reasons} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const mark: Record<Reason["status"], string> = { met: "✓", blank: "?", unsure: "?", short: "!", conflict: "✗" };

/** What was checked, problems first. */
function ReasonList({ reasons }: { reasons: Reason[] }) {
  const sorted = [...reasons].sort((a, b) => Number(a.status === "met") - Number(b.status === "met"));
  return (
    <ul className="mt-0.5 flex flex-col text-small">
      {sorted.map((r, i) => (
        <li key={i} className={`flex gap-1.5 ${r.status === "met" ? "text-muted" : ""}`}>
          <span aria-hidden className="w-3 shrink-0 text-center">
            {mark[r.status]}
          </span>
          <span>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}
