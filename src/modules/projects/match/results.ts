import type { AdviceLists, NotionNeed } from "@/modules/projects/rules/advice";
import { fabricFrom, matchFabric, type FabricMatch, type MatchResult, type MatchRules, type PatternNeeds, type Reason } from "@/modules/projects/rules/match";
import { matchNotions } from "@/modules/projects/rules/notions";

/** A stash item that might match: what's shown for it, and its attributes to match on. */
export type Candidate = {
  id: string;
  /** The item type's key, such as fabric or zipper. */
  type: string;
  title: string;
  /** The status as shown, so allocated shows as available with the add-on off (MOD-5). */
  status: string;
  thumbnailUrl: string | null;
  attributes: Record<string, unknown>;
};

/**
 * Available and allocated items are in results, and allocated ones are
 * labelled. Wishlist, used, and removed items are left out (MATCH-6, MATCH-7).
 */
export function matchable(status: string): boolean {
  return status === "available" || status === "allocated";
}

export type FabricRow = { item: Candidate; match: FabricMatch };

/** Results grouped as Match and Possible match, plus those left out, each in stash order (MATCH-5). */
export type Grouped<T> = { match: T[]; possible: T[]; leftOut: T[] };

/** Every matchable fabric against the pattern, grouped (MATCH-1, MATCH-5). */
export function fabricResults(
  candidates: readonly Candidate[],
  needs: PatternNeeds,
  rules: MatchRules,
  lists: AdviceLists,
): Grouped<FabricRow> {
  const grouped: Grouped<FabricRow> = { match: [], possible: [], leftOut: [] };
  for (const item of candidates) {
    if (item.type !== "fabric" || !matchable(item.status)) continue;
    const match = matchFabric(fabricFrom(item.attributes), needs, rules, lists);
    const group = match.result === "match" ? grouped.match : match.result === "possible" ? grouped.possible : grouped.leftOut;
    group.push({ item, match });
  }
  return grouped;
}

export type NotionRow = { item: Candidate; match: { result: MatchResult; reasons: Reason[] } };

/**
 * Each of the pattern's notions, for the views chosen, with the stash
 * notions of its kind grouped (MATCH-3, MATCH-5 to MATCH-7). Interfacing
 * with no amount on the notions line uses the yardage chart for the sizes chosen.
 */
export function notionResults(
  needs: readonly NotionNeed[],
  candidates: readonly Candidate[],
  chart: Pick<PatternNeeds, "yardage" | "sizeOrder" | "selection" | "views">,
  rules: MatchRules,
): { need: NotionNeed; results: Grouped<NotionRow> }[] {
  const usable = candidates.filter((c) => c.type !== "fabric" && matchable(c.status));
  const byId = new Map(usable.map((c) => [c.id, c]));
  const items = usable.map((c) => ({ id: c.id, type: c.type, name: c.title, attributes: c.attributes }));
  return matchNotions(needs, items, chart, rules).map(({ need, matches }) => {
    const results: Grouped<NotionRow> = { match: [], possible: [], leftOut: [] };
    for (const m of matches) {
      const row = { item: byId.get(m.item.id)!, match: { result: m.result, reasons: m.reasons } };
      (m.result === "match" ? results.match : m.result === "possible" ? results.possible : results.leftOut).push(row);
    }
    return { need, results };
  });
}
