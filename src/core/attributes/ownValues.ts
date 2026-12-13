import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListValue } from "./types";

/** A stable stored value from a label: "Double gauze" → "double_gauze". */
export function valueFromLabel(label: string, taken: Set<string>): string {
  const base =
    label
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "value";
  let value = base;
  for (let n = 2; taken.has(value); n++) value = `${base}_${n}`;
  return value;
}

/** The existing value with the same label, ignoring case, if any. */
export function findByLabel(existing: ListValue[], label: string): ListValue | undefined {
  const wanted = label.trim().toLowerCase();
  return existing.find((v) => v.label.toLowerCase() === wanted);
}

/**
 * Adds the user's own value to a list (STASH-3), or returns the existing
 * one if the list already has that label. Only this user sees it.
 */
export async function addOwnListValue(
  supabase: SupabaseClient,
  listKey: string,
  label: string,
  /** Null for a list shared across crafts, such as measurement types. */
  collectionTypeId: string | null,
  existing: ListValue[],
): Promise<ListValue> {
  const clean = label.trim().replace(/\s+/g, " ");
  if (clean === "") throw new Error("Type a value to add.");
  const match = findByLabel(existing, clean);
  if (match) return match;

  const value = valueFromLabel(clean, new Set(existing.map((v) => v.value)));
  const { data, error } = await supabase
    .from("list_values")
    .insert({
      list_key: listKey,
      collection_type_id: collectionTypeId,
      value,
      label: clean,
      sort_order: 1000 + existing.length,
    })
    .select("id")
    .single();
  if (error) throw new Error(`"${clean}" wasn't added: ${error.message}`);
  return { id: data.id, listKey, value, label: clean, isOwn: true };
}

/**
 * Renames one of the user's own list values. The stored value stays the
 * same, so everything saved with it keeps it. Starting values can't be
 * renamed: row-level security allows only the user's own rows.
 */
export async function renameOwnListValue(supabase: SupabaseClient, id: string, label: string, existing: ListValue[]): Promise<string> {
  const clean = label.trim().replace(/\s+/g, " ");
  if (clean === "") throw new Error("Type a name.");
  const other = findByLabel(existing.filter((v) => v.id !== id), clean);
  if (other) throw new Error(`"${other.label}" is already in the list.`);
  const { error } = await supabase.from("list_values").update({ label: clean }).eq("id", id);
  if (error) throw new Error(`The name wasn't changed: ${error.message}`);
  return clean;
}
