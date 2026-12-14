import type { SupabaseClient } from "@supabase/supabase-js";
import { getAttributeDefinitions, getLists } from "@/core/attributes/load";
import { sizeOrder } from "@/core/attributes/chartGrid";
import { chartsFromAttributes } from "@/core/capture/patternRead";
import { getItemTypes } from "@/core/capture/itemTypes";
import { getItem, type ItemDetail } from "@/core/items/browse";
import { itemTitle } from "@/core/items/title";
import { measurementTypeListKey } from "@/modules/projects/people/measurements";
import type { SizeRules } from "@/modules/projects/rules/size";
import { getSizeRules } from "./load";
import type { SizeSuggestions } from "./SizeSuggestions";

/** What the sizes screen needs from the pattern, without the people and measurements. */
export type PatternSizeProps = Omit<Parameters<typeof SizeSuggestions>[0], "people" | "measurements" | "saving" | "rules">;

/**
 * A pattern and what the sizes screen needs from it: its body measurement
 * and yardage charts, garments, views, and the size rules (SIZE-1 to
 * SIZE-4). Null when it isn't a pattern in a collection type the add-on is
 * offered for (MOD-3).
 */
export async function loadPatternSizes(
  supabase: SupabaseClient,
  itemId: string,
  offeredFor: string[],
): Promise<{ item: ItemDetail; title: string; rules: SizeRules | null; props: PatternSizeProps } | null> {
  const [item, itemTypes] = await Promise.all([getItem(supabase, itemId), getItemTypes(supabase)]);
  if (!item || !offeredFor.includes(item.collectionTypeId)) return null;
  const type = itemTypes.find((t) => t.id === item.itemTypeId);
  if (type?.key !== "pattern") return null;

  const definitions = await getAttributeDefinitions(supabase, type.id);
  const listKeys = [...new Set([measurementTypeListKey, ...definitions.flatMap((d) => (d.listKey ? [d.listKey] : []))])];
  const [lists, rules] = await Promise.all([getLists(supabase, listKeys, item.collectionTypeId), getSizeRules(supabase, item.collectionTypeId)]);

  const saved = chartsFromAttributes(item.attributes);
  const chart = saved?.charts.body_measurement_chart ?? [];
  const yardageChart = saved?.charts.yardage_chart ?? [];
  const garment = item.attributes.garment_type;
  const garmentTypes = (Array.isArray(garment) ? garment : [garment]).filter((g): g is string => typeof g === "string");
  const yardageSizes = [...new Set(yardageChart.map((e) => e.size))];
  const sizesAttribute = item.attributes.sizes;
  const listedSizes = (Array.isArray(sizesAttribute) ? sizesAttribute : [sizesAttribute]).filter(
    (s): s is string => typeof s === "string" && s.trim() !== "",
  );

  return {
    item,
    title: itemTitle(item, type.label, definitions, lists),
    rules,
    props: {
      chart,
      chartNotChecked: saved?.marks.body_measurement_chart === "not_checked",
      garmentTypes,
      garmentLabels: (lists.garment_type ?? []).map((t) => ({ value: t.value, label: t.label })),
      types: (lists[measurementTypeListKey] ?? []).map((t) => ({ value: t.value, label: t.label })),
      patternSizes: yardageSizes.length > 0 ? yardageSizes : listedSizes,
      yardageChart,
      views: saved?.charts.views ?? [],
      sizeOrder: sizeOrder(chart, yardageChart),
    },
  };
}
