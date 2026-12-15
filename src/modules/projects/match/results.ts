import type { AdviceLists } from "@/modules/projects/rules/advice";
import { fabricFrom, matchFabric, type FabricMatch, type MatchRules, type PatternNeeds } from "@/modules/projects/rules/match";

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
