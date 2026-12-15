import { sizeOrder } from "@/core/attributes/chartGrid";
import { chartsFromAttributes } from "@/core/capture/patternRead";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { readFabricAdvice, readNotions, type AdviceLists, type FabricAdvice, type NotionNeed } from "@/modules/projects/rules/advice";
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

/** A fabric and a pattern's result, with the suggestion it fits best, such as "Suggested for view B: “lawn”". */
export type FabricRow = { item: Candidate; match: FabricMatch; note: string | null };

/** The pattern suggestion a fabric was checked against, in words. */
export function adviceNote(match: FabricMatch): string | null {
  const a = match.advice;
  if (!a) return null;
  return `Suggested${a.view ? ` for view ${a.view}` : ""}: “${a.text}”`;
}

/**
 * Results grouped as Match and Possible match, plus those with too few
 * details to tell and those left out, each in stash order (MATCH-5).
 */
export type Grouped<T> = { match: T[]; possible: T[]; unclear: T[]; leftOut: T[] };

function empty<T>(): Grouped<T> {
  return { match: [], possible: [], unclear: [], leftOut: [] };
}

/** The group for a result. */
function groupFor<T>(grouped: Grouped<T>, result: MatchResult): T[] {
  return result === "match" ? grouped.match : result === "possible" ? grouped.possible : result === "unclear" ? grouped.unclear : grouped.leftOut;
}

/** Every matchable fabric against the pattern, grouped (MATCH-1, MATCH-5). */
export function fabricResults(
  candidates: readonly Candidate[],
  needs: PatternNeeds,
  rules: MatchRules,
  lists: AdviceLists,
): Grouped<FabricRow> {
  const grouped = empty<FabricRow>();
  for (const item of candidates) {
    if (item.type !== "fabric" || !matchable(item.status)) continue;
    const match = matchFabric(fabricFrom(item.attributes), needs, rules, lists);
    groupFor(grouped, match.result).push({ item, match, note: adviceNote(match) });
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
    const results = empty<NotionRow>();
    for (const m of matches) {
      const row = { item: byId.get(m.item.id)!, match: { result: m.result, reasons: m.reasons } };
      groupFor(results, m.result).push(row);
    }
    return { need, results };
  });
}

/** Patterns for a fabric, grouped, plus those with no fabric advice to check against. */
export type PatternGroups = Grouped<FabricRow> & { noAdvice: Candidate[] };

/**
 * The stash patterns a fabric fits (MATCH-2): each pattern's fabric advice
 * and yardage, for every view and every size on its chart, since no sizes
 * or views are chosen yet. Patterns with no fabric advice saved are kept
 * apart, since they recommend nothing to match.
 */
export function patternResults(
  fabric: Record<string, unknown>,
  patterns: readonly Candidate[],
  rules: MatchRules,
  lists: AdviceLists,
): PatternGroups {
  const grouped: PatternGroups = { ...empty<FabricRow>(), noAdvice: [] };
  const have = fabricFrom(fabric);
  for (const item of patterns) {
    if (item.type !== "pattern" || !matchable(item.status)) continue;
    const charts = chartsFromAttributes(item.attributes)?.charts;
    const advice = (charts?.fabric_recommendations ?? []).flatMap((r) => readFabricAdvice(r, lists));
    if (advice.length === 0) {
      grouped.noAdvice.push(item);
      continue;
    }
    const yardage = charts?.yardage_chart ?? [];
    const order = sizeOrder(charts?.body_measurement_chart ?? [], yardage);
    const match = matchFabric(have, { advice, yardage, sizeOrder: order, selection: null, views: [] }, rules, lists);
    groupFor(grouped, match.result).push({ item, match, note: adviceNote(match) });
  }
  return grouped;
}

/** What a pattern's saved details say it needs, for matching (decision 0021). */
export type PatternWording = { advice: FabricAdvice[]; notions: NotionNeed[]; yardage: YardageEntry[]; sizeOrder: string[] };

/** A pattern's fabric advice, notions, and yardage, from its details as saved or about to be (MATCH-1, MATCH-4). */
export function patternWording(attributes: Record<string, unknown>, lists: AdviceLists): PatternWording {
  const charts = chartsFromAttributes(attributes)?.charts;
  const yardage = charts?.yardage_chart ?? [];
  return {
    advice: (charts?.fabric_recommendations ?? []).flatMap((r) => readFabricAdvice(r, lists)),
    notions: (charts?.notions_required ?? []).flatMap(readNotions),
    yardage,
    sizeOrder: sizeOrder(charts?.body_measurement_chart ?? [], yardage),
  };
}
