import type { BodyMeasurementEntry, FinishedMeasurementEntry, YardageEntry } from "@/core/ai/readPatternSleeve";
import { parseChartAmount, parseFabricWidth } from "@/core/units/parse";
import { rowKey, type AnyEntry, type ChartKey } from "./spotCheck";

/**
 * Editing a saved pattern's whole chart on a computer (CAP-6, decision 0014,
 * step 3 of the M3 review item). The chart is laid out as a grid, one row per
 * width or measurement and one column per size. The user can change, clear,
 * or fill in any amount, rename a row (its material, views, width, and nap,
 * or its measurement), add or remove rows, and add or remove sizes. Pure
 * functions, so the screen only shows the state.
 */

/**
 * What names a row, as the user types it. Yardage rows use material, view,
 * width, and nap; body measurement rows use measurement; finished
 * measurement rows use view and measurement. Any row can have a size range,
 * in a chart with two ranges.
 */
export type RowFields = { material: string; view: string; width: string; nap: string; measurement: string; range: string };

export type DraftRow = {
  /** The row's id: its key as read, or "new-1" and so on for an added row. */
  id: string;
  /** Its key as read, to find its saved entries. Null for an added row. */
  readKey: string | null;
  fields: RowFields;
  /** The fields as read, to tell whether the row was renamed. */
  readFields: RowFields;
  /** The row's usual unit, given to an amount typed without one. */
  unit: string | null;
  /** The text in each size's cell. Empty for no entry. */
  cells: Record<string, string>;
};

export type ChartDraft = { chart: ChartKey; sizes: string[]; rows: DraftRow[]; added: number };

export type CellError = { row: string; size: string; message: string };
export type RowError = { row: string; message: string };

/** How a body measurement's stored value shows, and back: "bust" ↔ "Bust". */
export type MeasurementNames = { label: (value: string) => string; value: (typed: string) => string };

const plainNames: MeasurementNames = { label: (v) => v, value: (t) => t };

const blankFields: RowFields = { material: "", view: "", width: "", nap: "", measurement: "", range: "" };

function fieldsOf(chart: ChartKey, e: AnyEntry, names: MeasurementNames): RowFields {
  const base = { ...blankFields, range: e.size_range ?? "" };
  if (chart === "yardage_chart") {
    const y = e as YardageEntry;
    return { ...base, material: y.material, view: y.view ?? "", width: y.fabric_width?.text ?? "", nap: y.nap ?? "" };
  }
  if (chart === "body_measurement_chart") {
    return { ...base, measurement: names.label((e as BodyMeasurementEntry).measurement_type) };
  }
  const f = e as FinishedMeasurementEntry;
  return { ...base, view: f.view ?? "", measurement: f.measurement };
}

/** The chart as a grid of cells, each holding its entry's text as printed. */
export function startChartDraft(chart: ChartKey, entries: AnyEntry[], sizes: string[], names: MeasurementNames = plainNames): ChartDraft {
  const rows = new Map<string, DraftRow>();
  const units = new Map<string, Map<string | null, number>>();
  for (const e of entries) {
    const key = rowKey(chart, e);
    let row = rows.get(key);
    if (!row) {
      const fields = fieldsOf(chart, e, names);
      row = { id: key, readKey: key, fields, readFields: fields, unit: null, cells: {} };
      rows.set(key, row);
    }
    // A size read twice in a row shows its first entry, as the charts do.
    if (!(e.size in row.cells)) row.cells[e.size] = e.original_text;
    const counts = units.get(key) ?? new Map<string | null, number>();
    counts.set(e.unit, (counts.get(e.unit) ?? 0) + 1);
    units.set(key, counts);
  }
  for (const row of rows.values()) {
    row.unit = [...units.get(row.id)!.entries()].sort((a, b) => b[1] - a[1])[0][0];
    for (const size of sizes) row.cells[size] ??= "";
  }
  return { chart, sizes, rows: [...rows.values()], added: 0 };
}

/** The user typed in a cell. */
export function setCell(draft: ChartDraft, row: string, size: string, text: string): ChartDraft {
  return { ...draft, rows: draft.rows.map((r) => (r.id === row ? { ...r, cells: { ...r.cells, [size]: text } } : r)) };
}

/** The user renamed part of a row, such as its width. */
export function setField(draft: ChartDraft, row: string, field: keyof RowFields, text: string): ChartDraft {
  return { ...draft, rows: draft.rows.map((r) => (r.id === row ? { ...r, fields: { ...r.fields, [field]: text } } : r)) };
}

/**
 * Adds an empty row at the end. A yardage row starts like the last one, since
 * it's usually another width of the same fabric. Its unit is the chart's
 * usual one. Returns the draft and the new row's id.
 */
export function addRow(draft: ChartDraft): { draft: ChartDraft; id: string } {
  const added = draft.added + 1;
  const id = `new-${added}`;
  const last = draft.rows.at(-1);
  const fields =
    draft.chart === "yardage_chart" && last ? { ...last.fields, width: "" } : { ...blankFields, range: last?.fields.range ?? "" };
  const units = new Map<string | null, number>();
  for (const r of draft.rows) units.set(r.unit, (units.get(r.unit) ?? 0) + 1);
  const unit = [...units.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const row: DraftRow = {
    id,
    readKey: null,
    fields,
    readFields: blankFields,
    unit,
    cells: Object.fromEntries(draft.sizes.map((s) => [s, ""])),
  };
  return { draft: { ...draft, rows: [...draft.rows, row], added }, id };
}

export function removeRow(draft: ChartDraft, row: string): ChartDraft {
  return { ...draft, rows: draft.rows.filter((r) => r.id !== row) };
}

/** Adds a size column, before another size or at the end. */
export function addSize(draft: ChartDraft, size: string, before: string | null): ChartDraft {
  if (draft.sizes.includes(size)) return draft;
  const at = before === null ? -1 : draft.sizes.indexOf(before);
  const sizes = at < 0 ? [...draft.sizes, size] : [...draft.sizes.slice(0, at), size, ...draft.sizes.slice(at)];
  return { ...draft, sizes, rows: draft.rows.map((r) => ({ ...r, cells: { ...r.cells, [size]: "" } })) };
}

/** Removes a size column and its amounts. */
export function removeSize(draft: ChartDraft, size: string): ChartDraft {
  return {
    ...draft,
    sizes: draft.sizes.filter((s) => s !== size),
    rows: draft.rows.map((r) => {
      const cells = { ...r.cells };
      delete cells[size];
      return { ...r, cells };
    }),
  };
}

/** A new size's name, checked: not empty and not already a size. Null when fine. */
export function sizeError(sizes: string[], size: string): string | null {
  const name = size.trim();
  if (name === "") return "Enter a size, such as 14 or XL.";
  if (sizes.some((s) => s.toLowerCase() === name.toLowerCase())) return `There's already a size ${name}.`;
  return null;
}

const sameFields = (a: RowFields, b: RowFields) =>
  (Object.keys(a) as (keyof RowFields)[]).every((k) => a[k].trim() === b[k].trim());

/** The row's naming fields as stored on its entries, or an error. */
function rowValues(
  chart: ChartKey,
  fields: RowFields,
  names: MeasurementNames,
): { ok: true; values: Partial<AnyEntry> } | { ok: false; message: string } {
  const orNull = (t: string) => (t.trim() === "" ? null : t.trim());
  // Undefined, not null, so a cleared range is left out when saved.
  const size_range = fields.range.trim() || undefined;
  if (chart === "yardage_chart") {
    if (fields.material.trim() === "") return { ok: false, message: "Name what the amounts are for, such as Fabric or Lining." };
    const width = parseFabricWidth(fields.width);
    if (fields.width.trim() !== "" && !width) return { ok: false, message: `Enter a width such as 45", 44/45" or 150 cm.` };
    const values: Partial<YardageEntry> = { material: fields.material.trim(), view: orNull(fields.view), nap: orNull(fields.nap), fabric_width: width, size_range };
    return { ok: true, values };
  }
  if (fields.measurement.trim() === "") return { ok: false, message: "Name the measurement, such as Bust." };
  if (chart === "body_measurement_chart") {
    return { ok: true, values: { measurement_type: names.value(fields.measurement.trim()), size_range } as Partial<BodyMeasurementEntry> };
  }
  return { ok: true, values: { view: orNull(fields.view), measurement: fields.measurement.trim(), size_range } as Partial<FinishedMeasurementEntry> };
}

/**
 * The chart's entries with the grid's changes.
 * - A changed cell is read like any chart amount and replaces its entry's
 *   amount, unit, and text (UNIT-1). Typed without a unit, it takes its row's.
 * - A cleared cell, a removed row, or a removed size removes its entries.
 * - A filled-in empty cell adds an entry named like its row.
 * - A renamed row renames all its entries.
 * Cells that aren't amounts, and rows that can't be named, are listed as
 * errors. `rowOf` gives each entry's row id, for showing flags in the grid.
 */
export function applyChartDraft(
  draft: ChartDraft,
  entries: AnyEntry[],
  names: MeasurementNames = plainNames,
): { entries: AnyEntry[]; rowOf: string[]; errors: CellError[]; rowErrors: RowError[]; changed: boolean } {
  const errors: CellError[] = [];
  const rowErrors: RowError[] = [];
  let changed = false;

  // Each row's naming values, and whether two rows end up with the same name.
  const values = new Map<string, Partial<AnyEntry>>();
  const renamed = new Set<string>();
  const keys = new Map<string, string>();
  for (const row of draft.rows) {
    const named = rowValues(draft.chart, row.fields, names);
    if (!named.ok) {
      // A new row with no amounts yet is left out quietly; one with amounts needs a name.
      if (row.readKey || draft.sizes.some((s) => (row.cells[s] ?? "").trim() !== "")) rowErrors.push({ row: row.id, message: named.message });
      continue;
    }
    if (row.readKey && !sameFields(row.fields, row.readFields)) renamed.add(row.id);
    const key = rowKey(draft.chart, { size: "", amount: 0, unit: null, original_text: "", ...named.values } as AnyEntry);
    const other = keys.get(key);
    if (other !== undefined) {
      rowErrors.push({ row: row.id, message: "Another row has the same name. Give each row its own, or remove one." });
      continue;
    }
    keys.set(key, row.id);
    values.set(row.id, named.values);
  }

  const read = (row: DraftRow, size: string, text: string) => {
    const parsed = parseChartAmount(text);
    if (!parsed) {
      errors.push({ row: row.id, size, message: "Enter an amount, such as 2 3/8 yd or 84-88 cm." });
      return null;
    }
    const unit = parsed.unit ?? row.unit;
    return draft.chart === "yardage_chart"
      ? { amount: parsed.amount, unit, original_text: text }
      : { amount: parsed.amount, amount_min: parsed.amount_min, unit, original_text: text };
  };

  const byReadKey = new Map(draft.rows.filter((r) => r.readKey).map((r) => [r.readKey!, r]));
  const sizes = new Set(draft.sizes);
  const seen = new Set<string>();
  const next: { entry: AnyEntry; row: string }[] = [];

  for (const e of entries) {
    const row = byReadKey.get(rowKey(draft.chart, e));
    if (!row || !sizes.has(e.size)) {
      changed = true; // Its row or size was removed.
      continue;
    }
    const named = values.get(row.id);
    // A row that can't be named keeps its entries as they were until it's fixed.
    const base = named && renamed.has(row.id) ? ({ ...e, ...named } as AnyEntry) : e;
    if (base !== e) changed = true;
    const cell = `${row.id}\u0000${e.size}`;
    if (seen.has(cell)) {
      next.push({ entry: base, row: row.id }); // A second entry for the same cell: kept.
      continue;
    }
    seen.add(cell);
    const text = (row.cells[e.size] ?? "").trim();
    if (text === e.original_text.trim()) {
      next.push({ entry: base, row: row.id });
    } else if (text === "") {
      changed = true; // Cleared: the entry goes.
    } else {
      const fixed = read(row, e.size, text);
      if (fixed) changed = true;
      next.push({ entry: fixed ? ({ ...base, ...fixed } as AnyEntry) : base, row: row.id });
    }
  }

  // Empty cells the user filled in, and added rows, become new entries.
  for (const row of draft.rows) {
    const named = values.get(row.id);
    for (const size of draft.sizes) {
      const text = (row.cells[size] ?? "").trim();
      if (text === "" || seen.has(`${row.id}\u0000${size}`)) continue;
      const fixed = read(row, size, text);
      if (!fixed || !named) continue;
      changed = true;
      next.push({ entry: { size, ...named, ...fixed } as AnyEntry, row: row.id });
    }
  }

  // Charts show rows and sizes in the order of their entries, so keep them
  // in the grid's order: by row, then by size.
  if (changed) {
    const rowIndex = new Map(draft.rows.map((r, i) => [r.id, i]));
    const sizeIndex = new Map(draft.sizes.map((s, i) => [s, i]));
    next.sort((a, b) => rowIndex.get(a.row)! - rowIndex.get(b.row)! || sizeIndex.get(a.entry.size)! - sizeIndex.get(b.entry.size)!);
  }
  return { entries: next.map((n) => n.entry), rowOf: next.map((n) => n.row), errors, rowErrors, changed };
}
