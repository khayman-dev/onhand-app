import type { Compared, FittingNote, SizeNote } from "@/modules/projects/rules/size";

/**
 * The reasons for a size suggestion in words (SIZE-2). Each quotes the
 * person's measurement as recorded and the chart value as printed, so
 * nothing converted is shown (UNIT-4).
 */

/** A measurement type's label, such as "Full hip" for "hip". Unknown types show as stored. */
export type LabelOf = (measurementType: string) => string;

/** Why a size was suggested, such as "Full hip 45 in is between 18 (44 in) and 20 (46 in), so 20". */
export function comparedText(c: Compared, label: LabelOf): string {
  const what = `${label(c.measurementType)} ${c.person.originalText}`;
  if (c.smaller) {
    return `${what} is between ${c.smaller.size} (${c.smaller.chartText}) and ${c.size} (${c.chartText}), so ${c.size}.`;
  }
  return `${what} fits ${c.size} (${c.chartText}).`;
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
