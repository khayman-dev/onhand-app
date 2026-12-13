import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { groupSizes } from "@/core/attributes/chartGrid";
import { units, type UnitCode } from "@/core/units/units";
import { convert } from "./convert";

/**
 * Yardage for the selected sizes and views (SIZE-4, match rules in
 * requirements Section 7B). When several sizes are selected, each size's
 * amount is shown and the largest is the one to buy. Amounts are converted
 * only to find the largest; what's shown is what the chart printed (UNIT-4).
 */

/** The sizes selected in one size range. Range is null for a chart with one range. */
export type SelectedSizes = { range: string | null; sizes: string[] };

/**
 * The sizes to make: for every view, and, on a pattern with several
 * garments, for the views of each garment, such as size 18 for the jacket
 * view and 22 for the pants. Keyed by view label, such as "A".
 */
export type Selection = { all: SelectedSizes[]; byView?: Record<string, SelectedSizes[]> };

/** One amount on the chart and the selected sizes it's for. A size group such as "6-22" can cover several. */
export type YardageAmount = { sizes: string[]; text: string };

/** One row of the yardage chart: a material, view, and width, with the amounts for the selected sizes. */
export type YardageRow = {
  view: string | null;
  /** What it's for, as printed, such as "Fabric" or "Lining". */
  material: string;
  nap: string | null;
  /** The fabric width as printed. Null when the chart gives none. */
  width: string | null;
  /** The size range as printed, when the chart has two. */
  range: string | null;
  amounts: YardageAmount[];
  /**
   * The amount to buy: the largest, when the selected sizes need different
   * amounts. Null for one amount, or when amounts can't be compared, such as
   * one with no unit (UNIT-5).
   */
  largest: YardageAmount | null;
};

export type YardageResult = {
  rows: YardageRow[];
  /** Selected sizes the yardage chart has no amounts for. */
  missingSizes: string[];
};

/**
 * The yardage chart's rows for the selected sizes and views. `views` are
 * view labels such as "A"; empty means every view. An entry with no view is
 * for every view. An entry whose views all have their own sizes uses those;
 * any other uses the sizes for every view. `sizeOrder` is the pattern's sizes in order, to read size
 * groups such as "6-22". A yardage entry in a size range uses that range's
 * selection; one the selection has no range for uses every selected size.
 */
export function yardageFor(
  chart: readonly YardageEntry[],
  selection: Selection,
  views: readonly string[],
  sizeOrder: readonly string[],
): YardageResult {
  const order = [...sizeOrder];
  const sizesOf = (e: YardageEntry) => groupSizes(e.size, order) ?? [e.size];
  const inRange = (selected: readonly SelectedSizes[], range: string | null) => {
    const all = [...new Set(selected.flatMap((s) => s.sizes))];
    return selected.find((s) => s.range === range)?.sizes ?? all;
  };
  const selectedFor = (e: YardageEntry) => {
    const range = e.size_range || null;
    const labels = e.view ? viewLabels(e.view) : [];
    const own = labels.map((l) => selection.byView?.[l]);
    if (labels.length > 0 && own.every((o) => o !== undefined)) {
      return [...new Set(own.flatMap((o) => inRange(o!, range)))];
    }
    return inRange(selection.all, range);
  };
  const wanted = (e: YardageEntry) => views.length === 0 || !e.view || viewLabels(e.view).some((l) => views.includes(l));

  const rows = new Map<string, { row: YardageRow; entries: YardageEntry[] }>();
  for (const e of chart) {
    if (!wanted(e)) continue;
    const pick = selectedFor(e);
    if (!sizesOf(e).some((s) => pick.includes(s))) continue;
    const key = [e.view ?? "", e.material, e.nap ?? "", e.fabric_width?.text ?? "", e.size_range ?? ""].join("|");
    let found = rows.get(key);
    if (!found) {
      found = {
        row: {
          view: e.view,
          material: e.material,
          nap: e.nap,
          width: e.fabric_width?.text ?? null,
          range: e.size_range || null,
          amounts: [],
          largest: null,
        },
        entries: [],
      };
      rows.set(key, found);
    }
    found.entries.push(e);
  }

  const result: YardageRow[] = [];
  for (const { row, entries } of rows.values()) {
    const pick = selectedFor(entries[0]);
    const amounts: (YardageAmount & { entry: YardageEntry })[] = [];
    for (const size of order.length > 0 ? order.filter((s) => pick.includes(s)) : pick) {
      const entry = entries.find((e) => sizesOf(e).includes(size));
      if (!entry) continue;
      const same = amounts.find((a) => a.entry === entry);
      if (same) same.sizes.push(size);
      else amounts.push({ sizes: [size], text: entry.original_text, entry });
    }
    row.amounts = amounts.map(({ sizes, text }) => ({ sizes, text }));
    row.largest = largestOf(amounts);
    result.push(row);
  }

  const covered = new Set(chart.filter(wanted).flatMap(sizesOf));
  const allSelected = [...new Set(selection.all.flatMap((s) => s.sizes))];
  const missingSizes = allSelected.filter((s) => !covered.has(s));
  return { rows: result, missingSizes };
}

/** The largest amount, when there's more than one and they can all be compared. */
function largestOf(amounts: (YardageAmount & { entry: YardageEntry })[]): YardageAmount | null {
  if (amounts.length < 2) return null;
  let best: { a: YardageAmount; m: number } | null = null;
  for (const a of amounts) {
    const unit = a.entry.unit && Object.hasOwn(units, a.entry.unit) ? (a.entry.unit as UnitCode) : null;
    const m = unit ? convert(a.entry.amount, unit, "m") : null;
    if (m === null) return null;
    if (!best || m > best.m) best = { a: { sizes: a.sizes, text: a.text }, m };
  }
  return best?.a ?? null;
}

/** A chart's view, such as "A, B" or "C & D", as labels. */
export function viewLabels(view: string): string[] {
  return view
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((l) => l.trim())
    .filter((l) => l !== "");
}
