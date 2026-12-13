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
 * Which measurements pick the size comes from the sewing size rules
 * (ARCH-3), by garment type: bust for tops, coats, and jackets, hip for
 * pants and skirts, bust and hip for dresses. High bust counts with bust
 * only when the chart lists it. Others, such as waist, are easy to adjust,
 * so they're shown as fitting notes and never change the size.
 */

/** The sewing size rules, read from the collection type's `size` rule set. */
export type SizeRules = {
  tolerance: Tolerance;
  /** Measurements that pick each garment type's size, such as skirt: hip. */
  byGarmentType: Record<string, string[]>;
  /** Measurements shown as fitting notes for each garment type, such as skirt: waist. */
  fittingByGarmentType: Record<string, string[]>;
  /**
   * For a garment type the rules don't list, or none recorded: the first of
   * these the chart lists picks the size, and the rest the chart lists are
   * fitting notes.
   */
  otherGarmentTypes: string[];
  /** Measurements added when the chart lists them, such as high bust with bust. */
  alsoWhenListed: Record<string, string[]>;
  /** The order measurements are shown in, such as high bust, bust, waist, hip. */
  shownOrder: string[];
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

/**
 * A measurement that doesn't pick the size, such as waist, with the size it
 * fits, to adjust in fitting. Size is null when it's larger than every size.
 */
export type FittingNote = {
  measurementType: string;
  person: PersonMeasurement;
  size: string | null;
  chartText: string;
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
  /** Measurements to adjust in fitting, which don't change the size. */
  fitting: FittingNote[];
};

export type SizeSuggestion =
  /** The pattern has no body measurement chart: no suggestion, and the user chooses a size. */
  | { result: "no_chart" }
  | {
      result: "suggested";
      /** One per size range, so a chart with two ranges gets a size in each. */
      ranges: RangeSuggestion[];
      /** The measurements that pick the size, in the order shown. */
      measurements: string[];
      /** Measurements shown as fitting notes, in the order shown. */
      fittingMeasurements: string[];
      /**
       * The garment types each measurement picks the size for, such as bust:
       * jacket and top on a wardrobe pattern. Empty for no garment type.
       */
      pickedFor: Record<string, string[]>;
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

  const chosen = chooseMeasurements(input.garmentTypes, rules, listed);
  const measurements = shownOrder(chosen.picking, rules);
  const fittingMeasurements = shownOrder(chosen.fitting, rules);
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
    const fitting: FittingNote[] = [];
    for (const type of fittingMeasurements) {
      const rows = entries.filter((e) => e.measurement_type === type);
      const person = personOf(type);
      if (rows.length === 0 || !person) continue;
      const result = fitSize(person, rows, rules.tolerance);
      if (result.kind === "fits") fitting.push({ measurementType: type, person, size: result.size, chartText: result.chartText });
      else if (result.kind === "larger") fitting.push({ measurementType: type, person, size: null, chartText: result.largest.chartText });
    }
    const sizes = order.filter((s) => compared.some((c) => c.size === s));
    return { range, sizes, compared, notes, fitting };
  });

  return { result: "suggested", ranges, measurements, fittingMeasurements, pickedFor: chosen.pickedFor, personMissing, unknownNames };
}

/**
 * The measurements that pick the size, and those shown as fitting notes.
 * Each garment type's come from the rules. For a garment type the rules
 * don't list, or none recorded, the first of the other-types list the chart
 * gives picks the size, such as bust, or hip when there's no bust. Then any
 * the rules add when the chart lists them, such as high bust with bust. A
 * measurement that picks the size for one garment type isn't also a
 * fitting note.
 */
export function chooseMeasurements(
  garmentTypes: readonly string[],
  rules: SizeRules,
  listed: ReadonlySet<string>,
): { picking: string[]; fitting: string[]; pickedFor: Record<string, string[]> } {
  const picking = new Set<string>();
  const pickedFor: Record<string, string[]> = {};
  const pick = (m: string, g: string | null) => {
    picking.add(m);
    const list = (pickedFor[m] ??= []);
    if (g !== null && !list.includes(g)) list.push(g);
  };
  const fitting = new Set<string>();
  const types = garmentTypes.length > 0 ? garmentTypes : [null];
  for (const g of types) {
    const known = g !== null && rules.byGarmentType[g];
    if (known) {
      for (const m of rules.byGarmentType[g]) pick(m, g);
      for (const m of rules.fittingByGarmentType[g] ?? []) if (listed.has(m)) fitting.add(m);
    } else {
      const inChart = rules.otherGarmentTypes.filter((m) => listed.has(m));
      if (inChart.length > 0) pick(inChart[0], g);
      for (const m of inChart.slice(1)) fitting.add(m);
    }
  }
  for (const m of [...picking]) {
    for (const extra of rules.alsoWhenListed[m] ?? []) {
      if (!listed.has(extra)) continue;
      picking.add(extra);
      pickedFor[extra] = [...new Set([...(pickedFor[extra] ?? []), ...pickedFor[m]])];
    }
  }
  for (const m of picking) fitting.delete(m);
  return { picking: [...picking], fitting: [...fitting], pickedFor };
}

function shownOrder(types: string[], rules: SizeRules): string[] {
  const rank = (t: string) => {
    const i = rules.shownOrder.indexOf(t);
    return i === -1 ? rules.shownOrder.length : i;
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
  const strings = (value: unknown) =>
    Array.isArray(value) ? value.filter((m): m is string => typeof m === "string") : [];
  return {
    tolerance,
    byGarmentType,
    fittingByGarmentType: readLists(r.fitting_by_garment_type) ?? {},
    otherGarmentTypes: strings(r.other_garment_types),
    alsoWhenListed: readLists(r.also_when_listed) ?? {},
    shownOrder: strings(r.shown_order),
  };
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
