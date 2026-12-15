import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lists } from "@/core/attributes/types";
import { getLists } from "@/core/attributes/load";
import type { ItemType } from "@/core/capture/itemTypes";
import { itemTitle } from "@/core/items/title";
import { loadStash } from "@/core/search/loadStash";
import { chartsFromAttributes } from "@/core/capture/patternRead";
import { readFabricAdvice, readNotions, type AdviceLists, type FabricAdvice, type NotionNeed, type WordList } from "@/modules/projects/rules/advice";
import { readMatchRules, type MatchRules } from "@/modules/projects/rules/match";
import type { Candidate } from "./results";

/**
 * The sewing match rules for a collection type (ARCH-3). A user's own
 * changes to the rules, if any, come before the defaults. Null when the
 * collection type has no match rules, or they can't be read.
 */
export async function getMatchRules(supabase: SupabaseClient, collectionTypeId: string): Promise<MatchRules | null> {
  const { data, error } = await supabase
    .from("rule_sets")
    .select("rules, user_id")
    .eq("collection_type_id", collectionTypeId)
    .eq("key", "match")
    .order("user_id", { ascending: true, nullsFirst: false });
  if (error) throw new Error(`Couldn't load the match rules: ${error.message}`);
  for (const row of data ?? []) {
    const rules = readMatchRules(row.rules);
    if (rules) return rules;
  }
  return null;
}

/** The lists fabric advice is read with, with each value's other names. */
export async function getAdviceLists(supabase: SupabaseClient, collectionTypeId: string): Promise<AdviceLists> {
  const lists = await getLists(supabase, ["fiber", "fabric_construction", "fabric_type", "fabric_weight"], collectionTypeId);
  const words = (key: string): WordList => (lists[key] ?? []).map((v) => ({ value: v.value, label: v.label, aliases: v.aliases ?? [] }));
  return {
    fiber: words("fiber"),
    fabric_construction: words("fabric_construction"),
    fabric_type: words("fabric_type"),
    fabric_weight: words("fabric_weight"),
  };
}

/**
 * Stash items of the given types in a collection type, for matching, with
 * the status as shown (MOD-5). Every status is kept here; which ones are
 * shown is up to `matchable` (MATCH-6, MATCH-7).
 */
export async function loadCandidates(
  supabase: SupabaseClient,
  itemTypes: ItemType[],
  collectionTypeId: string,
  typeKeys: string[],
  showStatus: (status: string) => string,
): Promise<Candidate[]> {
  const wanted = itemTypes.filter((t) => t.collectionTypeId === collectionTypeId && typeKeys.includes(t.key));
  if (wanted.length === 0) return [];
  const stash = await loadStash(supabase, itemTypes, showStatus);
  const lists: Lists = stash.context.lists;
  return stash.items.flatMap((item) => {
    const type = wanted.find((t) => t.id === item.itemTypeId);
    if (!type) return [];
    return [
      {
        id: item.id,
        type: type.key,
        title: itemTitle(item, type.label, stash.context.definitions[type.id] ?? [], lists),
        status: item.status,
        thumbnailUrl: item.thumbnailUrl,
        attributes: item.attributes,
      },
    ];
  });
}

/** What matching the stash to a pattern needs, beyond the sizes screen (MATCH-1). */
export type PatternMatchData = {
  rules: MatchRules | null;
  lists: AdviceLists;
  advice: FabricAdvice[];
  fabrics: Candidate[];
  /** The pattern's notions, read from its saved wording (decision 0021). */
  notions: NotionNeed[];
  /** Zippers, buttons, interfacing, thread, and other notions in the stash. */
  notionItems: Candidate[];
};

/** The item types notions are matched against (MATCH-3). */
export const notionTypes = ["zipper", "buttons", "interfacing", "thread", "other_notion"];

/**
 * The pattern's fabric advice and notions, read from its saved wording
 * (decision 0021), and the fabric and notions in the stash to match.
 */
export async function loadPatternMatch(
  supabase: SupabaseClient,
  pattern: { collectionTypeId: string; attributes: Record<string, unknown> },
  itemTypes: ItemType[],
  showStatus: (status: string) => string,
): Promise<PatternMatchData> {
  const [rules, lists, candidates] = await Promise.all([
    getMatchRules(supabase, pattern.collectionTypeId),
    getAdviceLists(supabase, pattern.collectionTypeId),
    loadCandidates(supabase, itemTypes, pattern.collectionTypeId, ["fabric", ...notionTypes], showStatus),
  ]);
  const charts = chartsFromAttributes(pattern.attributes)?.charts;
  const advice = (charts?.fabric_recommendations ?? []).flatMap((r) => readFabricAdvice(r, lists));
  const notions = (charts?.notions_required ?? []).flatMap(readNotions);
  return {
    rules,
    lists,
    advice,
    fabrics: candidates.filter((c) => c.type === "fabric"),
    notions,
    notionItems: candidates.filter((c) => c.type !== "fabric"),
  };
}
