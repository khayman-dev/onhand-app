import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Which collection types the add-on is offered for: those that define both
 * matching and size rules (MOD-3). Sewing does. A collection type with
 * neither, such as a craft added without rules, gets no people, sizes, or
 * matching.
 */

/** The rule sets a collection type needs for the add-on. */
export const requiredRuleSets = ["size", "match"] as const;

/** What the add-on's prepare step reads. */
export type ProjectsPrepared = { collectionTypeIds: string[] };

/** Collection type ids with every required rule set, from rule set rows. */
export function collectionTypesWithRules(rows: readonly { collection_type_id: string; key: string }[]): string[] {
  const keys = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!keys.has(r.collection_type_id)) keys.set(r.collection_type_id, new Set());
    keys.get(r.collection_type_id)!.add(r.key);
  }
  return [...keys.entries()].filter(([, k]) => requiredRuleSets.every((need) => k.has(need))).map(([id]) => id);
}

export async function loadProjectsAvailability(supabase: SupabaseClient): Promise<ProjectsPrepared> {
  const { data, error } = await supabase
    .from("rule_sets")
    .select("collection_type_id, key")
    .in("key", [...requiredRuleSets]);
  if (error) throw new Error(`Couldn't read the matching and size rules: ${error.message}`);
  return { collectionTypeIds: collectionTypesWithRules(data ?? []) };
}

/** The prepare step's result, or none when it's missing or unreadable. */
export function readPrepared(prepared: unknown): ProjectsPrepared {
  const ids = (prepared as Partial<ProjectsPrepared> | undefined)?.collectionTypeIds;
  return { collectionTypeIds: Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [] };
}
