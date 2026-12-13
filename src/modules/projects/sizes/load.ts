import type { SupabaseClient } from "@supabase/supabase-js";
import { units, type UnitCode } from "@/core/units/units";
import { readSizeRules, type PersonMeasurement, type SizeRules } from "@/modules/projects/rules/size";

/**
 * The sewing size rules for a collection type (ARCH-3). A user's own
 * changes to the rules, if any, come before the defaults. Null when the
 * collection type has no size rules, or they can't be read.
 */
export async function getSizeRules(supabase: SupabaseClient, collectionTypeId: string): Promise<SizeRules | null> {
  const { data, error } = await supabase
    .from("rule_sets")
    .select("rules, user_id")
    .eq("collection_type_id", collectionTypeId)
    .eq("key", "size")
    .order("user_id", { ascending: true, nullsFirst: false });
  if (error) throw new Error(`Couldn't load the size rules: ${error.message}`);
  for (const row of data ?? []) {
    const rules = readSizeRules(row.rules);
    if (rules) return rules;
  }
  return null;
}

/** Every person's current measurements, by person id, in the shape the size module takes. */
export async function listAllCurrentMeasurements(supabase: SupabaseClient): Promise<Record<string, PersonMeasurement[]>> {
  const { data, error } = await supabase
    .from("current_measurements")
    .select("person_id, measurement_type, amount, unit, original_text");
  if (error) throw new Error(`Couldn't load measurements: ${error.message}`);
  const byPerson: Record<string, PersonMeasurement[]> = {};
  for (const r of data ?? []) {
    (byPerson[r.person_id] ??= []).push({
      measurementType: r.measurement_type,
      amount: Number(r.amount),
      unit: typeof r.unit === "string" && Object.hasOwn(units, r.unit) ? (r.unit as UnitCode) : null,
      originalText: r.original_text,
    });
  }
  return byPerson;
}
