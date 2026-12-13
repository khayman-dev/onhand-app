import type { BodyMeasurementEntry } from "@/core/ai/readPatternSleeve";
import { units, type UnitCode } from "@/core/units/units";
import { compare, readSizeTolerance, type Tolerance } from "./compare";
import { convert } from "./convert";

/**
 * Size suggestions (SIZE-1, SIZE-2, size rules in requirements Section 7B).
 *
 * Compares a person's current measurements with a pattern's body
 * measurement chart and suggests one or more sizes, with the measurements
 * compared as the reason. Nothing here changes a saved value: amounts are
 * converted only to compare them (UNIT-4), and results quote what was
 * entered and what the chart printed.
 *
 * Which measurements are compared comes from the sewing size rules
 * (ARCH-3): the ones for the pattern's garment types, and for a garment
 * type the rules don't list, the sizing measurements the chart gives.
 * Some, such as high bust, count only when the chart lists them.
 */

/** The sewing size rules, read from the collection type's `size` rule set. */
export type SizeRules = {
  tolerance: Tolerance;
  /** Measurements each garment type is sized by, such as skirt: waist and hip. */
  byGarmentType: Record<string, string[]>;
  /** Measurements added when the chart lists them, such as high bust with bust. */
  alsoWhenListed: Record<string, string[]>;
  /**
   * Measurements that pick a size, in the order they're shown. For a garment
   * type the rules don't list, the ones the chart gives are compared.
   */
  sizingMeasurements: string[];
};

/** A person's current measurement of one type, as recorded. */
export type PersonMeasurement = {
  measurementType: string;
  amount: number;
  unit: UnitCode | null;
  originalText: string;
};

/** One measurement compared, and the size it fits: the reason for a suggestion (SIZE-2). */
export type Compared = {
  measurementType: string;
  person: PersonMeasurement;
  size: string;
  /** The chart value for that size, as printed. */
  chartText: string;
  /**
   * When the measurement falls between two sizes, the smaller one. The
   * larger is suggested and both are shown (size rules).
   */
  smaller: { size: string; chartText: string } | null;
};

/** Something left out of a suggestion, stated so the user knows (size rules). */
export type SizeNote =
  /** The chart has no value for a measurement this garment type needs. */
  | { kind: "chart_missing"; measurementType: string }
  /** The measurement is larger than every size on the chart. */
  | { kind: "larger_than_chart"; measurementType: string; person: PersonMeasurement; largest: { size: string; chartText: string } }
  /** The chart gives no unit for this measurement, so it can't be compared (UNIT-5). */
  | { kind: "no_unit"; measurementType: string };

/** The suggestion for one size range, or for the whole chart when it has one range. */
export type RangeSuggestion = {
  /** The range label as printed, such as "00-16" or "D cup". Null for a chart with one range. */
  range: string | null;
  /** Suggested sizes in chart order. Empty when nothing could be compared. */
  sizes: string[];
  compared: Compared[];
  notes: SizeNote[];
};

export type SizeSuggestion =
  /** The pattern has no body measurement chart: no suggestion, and the user chooses a size. */
  | { result: "no_chart" }
  | {
      result: "suggested";
      /** One per size range, so a chart with two ranges gets a size in each. */
      ranges: RangeSuggestion[];
      /** The measurements compared, in the order shown. */
      measurements: string[];
      /** Needed measurements the person has no current record of. */
      personMissing: string[];
      /** Measurement names on the chart the app doesn't know, such as "Seat", kept as printed. */
      unknownNames: string[];
    };

export type SizeInput = {
  chart: readonly BodyMeasurementEntry[];
  /** The pattern's garment types, such as ["dress"]. Empty when not recorded. */
  garmentTypes: readonly string[];
  /** The person's current measurements. */
  person: readonly PersonMeasurement[];
  /** Every known measurement type value, to tell names kept as printed from known ones. */
  knownTypes: readonly string[];
  rules: SizeRules;
};

export function suggestSizes(input: SizeInput): SizeSuggestion {
  const { chart, rules } = input;
  if (chart.length === 0) return { result: "no_chart" };

  const listed = new Set(chart.map((e) => e.measurement_type));
  const known = new Set(input.knownTypes);
  const unknownNames = [...listed].filter((t) => !known.has(t));

  const required = requiredMeasurements(input.garmentTypes, rules, listed);
  const measurements = shownOrder(required, rules);
  const personOf = (type: string) => input.person.find((p) => p.measurementType === type) ?? null;
  const personMissing = measurements.filter((m) => !personOf(m));

  const ranges = rangeGroups(chart).map(({ range, entries }) => {
    const order = sizeOrder(entries);
    const compared: Compared[] = [];
    const notes: SizeNote[] = [];
    for (const type of measurements) {
      const rows = entries.filter((e) => e.measurement_type === type);
      if (rows.length === 0) {
        notes.push({ kind: "chart_missing", measurementType: type });
        continue;
      }
      const person = personOf(type);
      if (!person) continue;
      const result = fitSize(person, rows, rules.tolerance);
      if (result.kind === "no_unit") notes.push({ kind: "no_unit", measurementType: type });
      else if (result.kind === "larger") notes.push({ kind: "larger_than_chart", measurementType: type, person, largest: result.largest });
      else compared.push({ measurementType: type, person, size: result.size, chartText: result.chartText, smaller: result.smaller });
    }
    const sizes = order.filter((s) => compared.some((c) => c.size === s));
    return { range, sizes, compared, notes };
  });

  return { result: "suggested", ranges, measurements, personMissing, unknownNames };
}

/**
 * The measurements to compare: each garment type's from the rules, and for
 * a garment type the rules don't list, or none recorded, the sizing
 * measurements the chart gives. Then any the rules add when the chart lists
 * them, such as high bust with bust.
 */
export function requiredMeasurements(
  garmentTypes: readonly string[],
  rules: SizeRules,
  listed: ReadonlySet<string>,
): string[] {
  const needed = new Set<string>();
  const unlisted = garmentTypes.length === 0 || garmentTypes.some((g) => !rules.byGarmentType[g]);
  for (const g of garmentTypes) for (const m of rules.byGarmentType[g] ?? []) needed.add(m);
  if (unlisted) for (const m of rules.sizingMeasurements) if (listed.has(m)) needed.add(m);
  for (const m of [...needed]) {
    for (const extra of rules.alsoWhenListed[m] ?? []) if (listed.has(extra)) needed.add(extra);
  }
  return [...needed];
}

function shownOrder(types: string[], rules: SizeRules): string[] {
  const rank = (t: string) => {
    const i = rules.sizingMeasurements.indexOf(t);
    return i === -1 ? rules.sizingMeasurements.length : i;
  };
  return [...types].sort((a, b) => rank(a) - rank(b));
}

/** The chart's entries by size range, in the order the ranges are first printed. */
function rangeGroups(chart: readonly BodyMeasurementEntry[]): { range: string | null; entries: BodyMeasurementEntry[] }[] {
  const groups: { range: string | null; entries: BodyMeasurementEntry[] }[] = [];
  for (const e of chart) {
    const range = e.size_range ? e.size_range : null;
    let group = groups.find((g) => g.range === range);
    if (!group) groups.push((group = { range, entries: [] }));
    group.entries.push(e);
  }
  return groups;
}

function sizeOrder(entries: BodyMeasurementEntry[]): string[] {
  const sizes: string[] = [];
  for (const e of entries) if (!sizes.includes(e.size)) sizes.push(e.size);
  return sizes;
}

type Fit =
  | { kind: "fits"; size: string; chartText: string; smaller: Compared["smaller"] }
  | { kind: "larger"; largest: { size: string; chartText: string } }
  | { kind: "no_unit" };

/**
 * The smallest size the measurement fits: at or below the chart value, plus
 * the tolerance. For a range such as 84-88 cm, the top of the range counts.
 * When it's above the size below, it falls between the two, so both are
 * given.
 */
function fitSize(person: PersonMeasurement, rows: BodyMeasurementEntry[], tolerance: Tolerance): Fit {
  if (!person.unit || rows.some((r) => !chartUnit(r))) return { kind: "no_unit" };
  const mm = (amount: number, unit: UnitCode) => convert(amount, unit, "mm") ?? amount;
  const sorted = rows
    .map((r, i) => ({ r, i, top: mm(r.amount, chartUnit(r)!) }))
    .sort((a, b) => a.top - b.top || a.i - b.i)
    .map((x) => x.r);

  const personMm = mm(person.amount, person.unit);
  const at = sorted.findIndex(
    (r) => compare(person, { amount: r.amount, unit: chartUnit(r) }, tolerance).result === "meets",
  );
  if (at === -1) {
    const largest = sorted[sorted.length - 1];
    return { kind: "larger", largest: { size: largest.size, chartText: largest.original_text } };
  }
  const fit = sorted[at];
  const bottom = mm(fit.amount_min ?? fit.amount, chartUnit(fit)!);
  const below = at > 0 ? sorted[at - 1] : null;
  const between = below !== null && personMm < bottom - 1e-6;
  return {
    kind: "fits",
    size: fit.size,
    chartText: fit.original_text,
    smaller: between ? { size: below.size, chartText: below.original_text } : null,
  };
}

function chartUnit(e: BodyMeasurementEntry): UnitCode | null {
  return e.unit && Object.hasOwn(units, e.unit) ? (e.unit as UnitCode) : null;
}

/**
 * Reads the size rule set's JSON. Returns null when the tolerance or the
 * garment type rules are missing, so a broken rule set can't pass for one.
 */
export function readSizeRules(json: unknown): SizeRules | null {
  const tolerance = readSizeTolerance(json);
  if (!tolerance || typeof json !== "object" || json === null) return null;
  const r = json as Record<string, unknown>;
  const byGarmentType = readLists(r.measurements_by_garment_type);
  if (!byGarmentType) return null;
  const alsoWhenListed = readLists(r.also_when_listed) ?? {};
  const sizing = Array.isArray(r.sizing_measurements)
    ? r.sizing_measurements.filter((m): m is string => typeof m === "string")
    : [];
  // Without its own list, every measurement the garment types use picks a size.
  const fromTypes = [...new Set(Object.values(byGarmentType).flat())];
  return { tolerance, byGarmentType, alsoWhenListed, sizingMeasurements: sizing.length > 0 ? sizing : fromTypes };
}

function readLists(value: unknown): Record<string, string[]> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const lists: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(value)) {
    if (!Array.isArray(list)) continue;
    lists[key] = list.filter((m): m is string => typeof m === "string");
  }
  return lists;
}
