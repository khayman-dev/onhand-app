import type { BodyMeasurementEntry, FinishedMeasurementEntry, SleeveCharts, YardageEntry } from "@/core/ai/readPatternSleeve";
import { groupSizes, sizeOrder, sizesInRange } from "@/core/attributes/chartGrid";
import { parseChartAmount } from "@/core/units/parse";
import type { ChartCheck } from "./patternRead";

/**
 * The spot check for a pattern read's charts (CAP-6, decision 0014). The app
 * runs consistency checks on each chart and picks one entry per chart. The
 * user confirms or corrects those, plus any flagged entries, and each chart
 * is saved marked spot-checked once all of its entries to check are done.
 * Pure functions, so the screen only shows the state.
 */

export type ChartKey = "yardage_chart" | "body_measurement_chart" | "finished_measurements";
export const checkedCharts: ChartKey[] = ["yardage_chart", "body_measurement_chart", "finished_measurements"];

/** One entry for the user to look at. */
export type CheckItem = {
  chart: ChartKey;
  /** The entry's place in its chart. */
  index: number;
  /** "spot" for the entry the app picked; "flag" for one a consistency check flagged. */
  reason: "spot" | "flag";
  /** Why a flagged entry needs a look, such as "Less than size 12". */
  why: string | null;
  status: "open" | "confirmed";
  /** The amount as typed while correcting it. */
  text: string;
  error: string | null;
};

export type SpotCheck = { items: CheckItem[] };

export type AnyEntry = YardageEntry | BodyMeasurementEntry | FinishedMeasurementEntry;

/** Values outside these are flagged as unlikely, by unit. */
const believable: Record<string, [number, number]> = {
  yd: [0.125, 12],
  m: [0.1, 11],
  in: [1, 80],
  cm: [2, 200],
};

/**
 * Entries grouped into rows that should rise with size: one row per width or
 * measurement, and per size range when a chart has two.
 */
export function rowKey(chart: ChartKey, e: AnyEntry): string {
  const range = e.size_range ? `|${e.size_range}` : "";
  if (chart === "yardage_chart") {
    const y = e as YardageEntry;
    return [y.material, y.view ?? "", y.fabric_width?.text ?? "", y.nap ?? ""].join("|") + range;
  }
  if (chart === "body_measurement_chart") return (e as BodyMeasurementEntry).measurement_type + range;
  const f = e as FinishedMeasurementEntry;
  return `${f.view ?? ""}|${f.measurement}${range}`;
}


/**
 * Consistency checks for one chart: an amount that drops as sizes go up, a
 * unit that differs from the rest of its row, a value outside a believable
 * range, and a size missing from a row.
 */
export function consistencyFlags(chart: ChartKey, entries: AnyEntry[], sizes: string[]): { index: number; why: string }[] {
  const flags = new Map<number, string>();
  const rows = new Map<string, number[]>();
  entries.forEach((e, i) => rows.set(rowKey(chart, e), [...(rows.get(rowKey(chart, e)) ?? []), i]));

  for (const indexes of rows.values()) {
    const units = new Map<string | null, number>();
    for (const i of indexes) units.set(entries[i].unit, (units.get(entries[i].unit) ?? 0) + 1);
    const usual = [...units.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    const bySize = [...indexes].sort((a, b) => sizes.indexOf(entries[a].size) - sizes.indexOf(entries[b].size));
    bySize.forEach((i, n) => {
      const e = entries[i];
      if (e.unit !== usual && units.size > 1) flags.set(i, `A different unit from the rest of its row`);
      const range = e.unit ? believable[e.unit] : undefined;
      if (range && (e.amount < range[0] || e.amount > range[1])) flags.set(i, `An unlikely amount`);
      const before = n > 0 ? entries[bySize[n - 1]] : null;
      if (before && before.unit === e.unit && e.amount < before.amount) {
        flags.set(i, `Less than size ${before.size}, though sizes go up`);
      }
    });
  }

  // A size the pattern has, missing from a row, is noted on the row's first entry.
  if (chart === "yardage_chart") {
    for (const indexes of rows.values()) {
      const has = new Set(indexes.map((i) => entries[i].size));
      // A size group such as "6-22" covers its sizes, and a row with all of
      // a group's sizes doesn't need the group.
      for (const size of [...has]) for (const s of groupSizes(size, sizes) ?? []) has.add(s);
      const expected = sizesInRange(entries[indexes[0]].size_range, entries, sizes);
      const missing = expected.filter((s) => !has.has(s) && !groupSizes(s, sizes)?.every((g) => has.has(g)));
      if (missing.length > 0 && missing.length < expected.length && !flags.has(indexes[0])) {
        flags.set(indexes[0], `This row has no amount for size ${missing.join(", ")}`);
      }
    }
  }
  return [...flags.entries()].map(([index, why]) => ({ index, why }));
}

/**
 * Picks the one entry to spot-check in a chart: from its longest row, the
 * size in the middle, where a shifted column shows most clearly. Never a
 * flagged entry, since those are checked anyway.
 */
export function pickSpotEntry(chart: ChartKey, entries: AnyEntry[], sizes: string[], flagged: Set<number>): number | null {
  if (entries.length === 0) return null;
  const rows = new Map<string, number[]>();
  entries.forEach((e, i) => rows.set(rowKey(chart, e), [...(rows.get(rowKey(chart, e)) ?? []), i]));
  const longest = [...rows.values()].sort((a, b) => b.length - a.length)[0];
  const bySize = [...longest].sort((a, b) => sizes.indexOf(entries[a].size) - sizes.indexOf(entries[b].size));
  const middle = Math.floor(bySize.length / 2);
  // Nearest to the middle that isn't flagged.
  for (let step = 0; step < bySize.length; step++) {
    for (const i of [bySize[middle + step], bySize[middle - step]]) {
      if (i !== undefined && !flagged.has(i)) return i;
    }
  }
  return null;
}

/**
 * The entries to check for a read's charts: one picked per chart, plus every
 * flagged entry. `only` limits it to some charts, such as a saved pattern's
 * charts that aren't checked yet.
 */
export function startSpotCheck(charts: SleeveCharts, only: ChartKey[] = checkedCharts): SpotCheck {
  const sizes = sizeOrder(charts.body_measurement_chart, charts.yardage_chart, charts.finished_measurements);
  const items: CheckItem[] = [];
  for (const chart of checkedCharts.filter((c) => only.includes(c))) {
    const entries = charts[chart] as AnyEntry[];
    const flags = consistencyFlags(chart, entries, sizes);
    const spot = pickSpotEntry(chart, entries, sizes, new Set(flags.map((f) => f.index)));
    const open = (index: number, reason: CheckItem["reason"], why: string | null): CheckItem => ({
      chart,
      index,
      reason,
      why,
      status: "open",
      text: entries[index].original_text,
      error: null,
    });
    if (spot !== null) items.push(open(spot, "spot", null));
    for (const f of flags) items.push(open(f.index, "flag", f.why));
  }
  return { items };
}

/** The user typed in a check's amount. */
export function setCheckText(check: SpotCheck, n: number, text: string): SpotCheck {
  return { items: check.items.map((item, i) => (i === n ? { ...item, text, error: null } : item)) };
}

/**
 * The user confirmed a check, as is or corrected. A corrected amount is read
 * like any chart amount and replaces the entry's amount, unit, and text
 * (UNIT-1). Returns the charts with the change.
 */
export function confirmCheck(
  check: SpotCheck,
  n: number,
  charts: SleeveCharts,
): { check: SpotCheck; charts: SleeveCharts } {
  const item = check.items[n];
  const entries = charts[item.chart] as AnyEntry[];
  const entry = entries[item.index];
  const text = item.text.trim();
  let next = charts;
  if (text !== entry.original_text.trim()) {
    const parsed = parseChartAmount(text);
    if (!parsed) {
      const items = check.items.map((it, i) => (i === n ? { ...it, error: "Enter an amount, such as 2 3/8 yd or 84-88 cm." } : it));
      return { check: { items }, charts };
    }
    // A yardage entry has no range: a range there keeps only its top.
    const fixed =
      item.chart === "yardage_chart"
        ? { amount: parsed.amount, unit: parsed.unit, original_text: parsed.text }
        : { amount: parsed.amount, amount_min: parsed.amount_min, unit: parsed.unit, original_text: parsed.text };
    next = { ...charts, [item.chart]: entries.map((e, i) => (i === item.index ? { ...e, ...fixed } : e)) };
  }
  const items = check.items.map((it, i) => (i === n ? { ...it, status: "confirmed" as const, text, error: null } : it));
  return { check: { items }, charts: next };
}

/** Each chart's mark: spot-checked once all its entries to check are confirmed. */
export function chartChecks(check: SpotCheck): Record<ChartKey, ChartCheck> {
  const result = {} as Record<ChartKey, ChartCheck>;
  for (const chart of checkedCharts) {
    const items = check.items.filter((i) => i.chart === chart);
    result[chart] = items.length > 0 && items.every((i) => i.status === "confirmed") ? "spot_checked" : "not_checked";
  }
  return result;
}
