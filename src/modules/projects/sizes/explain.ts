import type { Compared, FittingNote, PersonMeasurement, RangeSuggestion, SizeNote } from "@/modules/projects/rules/size";

/**
 * The reasons for a size suggestion in words (SIZE-2). Each quotes the
 * person's measurement as recorded and the chart value as printed, so
 * nothing converted is shown (UNIT-4).
 */

/** A measurement type's label, such as "Full hip" for "hip". Unknown types show as stored. */
export type LabelOf = (measurementType: string) => string;

/** Why a size was suggested, such as "Full hip 45 in is between 18 (44 in) and 20 (46 in), so 20". */
export function comparedText(c: Compared, label: LabelOf, forGarments: string[] = []): string {
  const what = `${label(c.measurementType)} ${c.person.originalText}`;
  const forWhat = forGarments.length > 0 ? `, for the ${listText(forGarments.map(lower))}` : "";
  if (c.smaller) {
    return `${what} is between ${c.smaller.size} (${c.smaller.chartText}) and ${c.size} (${c.chartText}), so ${c.size}${forWhat}.`;
  }
  return `${what} fits ${c.size} (${c.chartText})${forWhat}.`;
}

/** Something left out of the suggestion, in words. */
export function noteText(n: SizeNote, label: LabelOf): string {
  switch (n.kind) {
    case "chart_missing":
      return `The chart doesn't give ${lower(label(n.measurementType))}, so it isn't compared.`;
    case "larger_than_chart":
      return `${label(n.measurementType)} ${n.person.originalText} is larger than the largest size, ${n.largest.size} (${n.largest.chartText}). No size from it.`;
    case "no_unit":
      return `The chart's ${lower(label(n.measurementType))} has no unit, so it isn't compared. Add the unit to the chart on a computer.`;
  }
}

/** A measurement to adjust in fitting, such as "Waist 30 in fits 16". */
export function fittingText(f: FittingNote, label: LabelOf): string {
  const what = `${label(f.measurementType)} ${f.person.originalText}`;
  return f.size ? `${what} fits ${f.size} (${f.chartText}).` : `${what} is larger than every size (largest ${f.chartText}).`;
}

/** A list of labels in words: "Full bust", "Full bust and Full hip", "A, B, and C". */
export function listText(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function lower(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Part of the body measurement chart, to show where a person falls on it. */
export type ChartSlice = {
  /** The sizes shown, in chart order. */
  sizes: string[];
  rows: {
    measurementType: string;
    /** The person's measurement as recorded, or null when there's none. */
    person: string | null;
    /** The chart value for each size, as printed. Null when the chart has none. */
    cells: (string | null)[];
    /** The size this measurement fits, to mark its cell. */
    fits: string | null;
  }[];
};

/**
 * The slice of a range's chart around the suggestion: from one size below
 * the smallest suggested to one above the largest. When nothing is
 * suggested because a measurement is larger than every size, the largest
 * sizes. Rows are the measurements that pick the size, then the fitting
 * notes. Null when there's nothing to show.
 */
export function chartSlice(
  entries: readonly { size: string; measurement_type: string; original_text: string }[],
  range: RangeSuggestion,
  measurements: readonly string[],
  fittingMeasurements: readonly string[],
  person: readonly PersonMeasurement[],
  around = 1,
): ChartSlice | null {
  const all: string[] = [];
  for (const e of entries) if (!all.includes(e.size)) all.push(e.size);
  const marked = range.sizes.map((s) => all.indexOf(s)).filter((i) => i >= 0);
  let from: number;
  let to: number;
  if (marked.length > 0) {
    from = Math.max(0, Math.min(...marked) - around);
    to = Math.min(all.length - 1, Math.max(...marked) + around);
  } else if (range.notes.some((n) => n.kind === "larger_than_chart")) {
    to = all.length - 1;
    from = Math.max(0, to - 2 * around);
  } else {
    return null;
  }
  const sizes = all.slice(from, to + 1);
  const fitOf = (type: string) =>
    range.compared.find((c) => c.measurementType === type)?.size ??
    range.fitting.find((f) => f.measurementType === type)?.size ??
    null;
  const rows = [...measurements, ...fittingMeasurements]
    .filter((type) => entries.some((e) => e.measurement_type === type))
    .map((type) => ({
      measurementType: type,
      person: person.find((p) => p.measurementType === type)?.originalText ?? null,
      cells: sizes.map((s) => entries.find((e) => e.size === s && e.measurement_type === type)?.original_text ?? null),
      fits: fitOf(type),
    }));
  return rows.length > 0 ? { sizes, rows } : null;
}
