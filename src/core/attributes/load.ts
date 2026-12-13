import type { SupabaseClient } from "@supabase/supabase-js";
import type { AttributeDefinition, Lists } from "./types";

/** The attributes of one item type, in order. */
export async function getAttributeDefinitions(
  supabase: SupabaseClient,
  itemTypeId: string,
): Promise<AttributeDefinition[]> {
  const { data, error } = await supabase
    .from("attribute_definitions")
    .select("key, label, data_type, is_multi_value, list_key, allowed_units, config, sort_order")
    .eq("item_type_id", itemTypeId)
    .order("sort_order");
  if (error) throw new Error(`Could not load attributes: ${error.message}`);
  return (data ?? []).map((row) => ({
    key: row.key,
    label: row.label,
    dataType: row.data_type,
    isMultiValue: row.is_multi_value,
    listKey: row.list_key,
    allowedUnits: row.allowed_units,
    config: row.config ?? {},
  }));
}

/**
 * Starting values plus the user's own, for the lists these attributes use
 * (STASH-3). Row-level security returns only the user's own additions.
 */
export async function getLists(
  supabase: SupabaseClient,
  listKeys: string[],
  /** Null for lists shared across crafts only, such as relationship. */
  collectionTypeId: string | null,
): Promise<Lists> {
  const lists: Lists = Object.fromEntries(listKeys.map((k) => [k, []]));
  if (listKeys.length === 0) return lists;
  const { data, error } = await supabase
    .from("list_values")
    .select("id, list_key, value, label, aliases, description, sort_order, user_id, collection_type_id")
    .in("list_key", listKeys)
    .or(collectionTypeId ? `collection_type_id.is.null,collection_type_id.eq.${collectionTypeId}` : "collection_type_id.is.null")
    .order("sort_order")
    .order("label");
  if (error) throw new Error(`Could not load lists: ${error.message}`);
  for (const row of data ?? []) {
    lists[row.list_key].push({
      id: row.id,
      listKey: row.list_key,
      value: row.value,
      label: row.label,
      isOwn: row.user_id !== null,
      aliases: Array.isArray(row.aliases) ? row.aliases : [],
      description: row.description ?? null,
    });
  }
  // Starting values first, then the user's own in the order added.
  for (const key of listKeys) lists[key].sort((a, b) => Number(a.isOwn) - Number(b.isOwn));
  return lists;
}
