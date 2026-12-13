import type { RangeSuggestion } from "@/modules/projects/rules/size";

/**
 * Sizes for each garment on a pattern with several, such as a wardrobe
 * pattern with a jacket sized by bust and pants sized by hip.
 */

/** Garments sized by the same measurements, such as the jacket and top by bust. */
export type GarmentGroup = {
  /** Stable key, from the measurements: "bust" or "hip". */
  key: string;
  /** Garment type values, such as ["jacket", "top"]. */
  garments: string[];
  /** The measurements that pick their size. */
  measurements: string[];
};

/**
 * The pattern's garments grouped by the measurements that pick their size.
 * `pickedFor` is the size suggestion's: each measurement's garments. A
 * garment with no measurement, such as when the chart gives none for it,
 * is its own group with nothing to suggest from.
 */
export function garmentGroups(garmentTypes: readonly string[], pickedFor: Record<string, string[]>): GarmentGroup[] {
  const groups: GarmentGroup[] = [];
  for (const g of garmentTypes) {
    const measurements = Object.keys(pickedFor).filter((m) => pickedFor[m].includes(g)).sort();
    const key = measurements.join("+");
    const found = groups.find((x) => x.key === key);
    if (found) found.garments.push(g);
    else groups.push({ key, garments: [g], measurements });
  }
  return groups;
}

/** A group's suggested sizes in a range: those its measurements fit, in chart order. */
export function groupSuggested(group: GarmentGroup, range: RangeSuggestion): string[] {
  const fits = new Set(range.compared.filter((c) => group.measurements.includes(c.measurementType)).map((c) => c.size));
  return range.sizes.filter((s) => fits.has(s));
}

/**
 * The garments a view is, from its name, such as "Jacket" or "Lined pants
 * with pockets" for pants. A word matches a garment's label or value,
 * ignoring capitals and a plural "s", so "Tops" is a top. Empty when no
 * garment's name is in the view's.
 */
export function viewGarments(viewName: string, garments: readonly { value: string; label: string }[]): string[] {
  const words = new Set(viewName.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(singular));
  return garments
    .filter((g) => [g.label, g.value].some((name) => words.has(singular(name.toLowerCase().trim()))))
    .map((g) => g.value);
}

function singular(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}
