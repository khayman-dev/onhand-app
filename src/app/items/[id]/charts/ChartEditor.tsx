"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { Button, ButtonLink } from "@/components/Button";
import { ErrorText } from "@/components/Field";
import type { SleeveCharts } from "@/core/ai/readPatternSleeve";
import { sizeOrder, sizesInRange, widthLabel } from "@/core/attributes/chartGrid";
import { viewCaption } from "@/core/attributes/patternViews";
import type { Lists } from "@/core/attributes/types";
import type { Attributes } from "@/core/attributes/values";
import {
  addRow,
  addSize,
  applyChartDraft,
  removeRow,
  removeSize,
  setCell,
  setField,
  sizeError,
  startChartDraft,
  type ChartDraft,
  type MeasurementNames,
  type RowFields,
} from "@/core/capture/chartEdit";
import type { ChartCheck, SavedChart } from "@/core/capture/patternRead";
import { checkedCharts, consistencyFlags, type AnyEntry, type ChartKey } from "@/core/capture/spotCheck";
import { units, type UnitCode } from "@/core/units/units";
import { createClient } from "@/lib/supabase/client";

const chartNames: Record<ChartKey, string> = {
  yardage_chart: "Yardage chart",
  body_measurement_chart: "Body measurements",
  finished_measurements: "Finished garment measurements",
};

const markNames: Record<ChartCheck, string> = {
  not_checked: "Saved as read, not checked yet.",
  spot_checked: "Spot-checked.",
  checked: "Checked against the sleeve.",
};

/** The fields that name a row, by chart, with their labels and an example. */
const rowFieldsOf: Record<ChartKey, { field: keyof RowFields; label: string; placeholder: string }[]> = {
  yardage_chart: [
    { field: "material", label: "For", placeholder: "Fabric" },
    { field: "view", label: "Views", placeholder: "A, B" },
    { field: "width", label: "Width", placeholder: '45"' },
    { field: "nap", label: "Nap", placeholder: "with nap" },
  ],
  body_measurement_chart: [{ field: "measurement", label: "Measurement", placeholder: "Bust" }],
  finished_measurements: [
    { field: "view", label: "Views", placeholder: "A" },
    { field: "measurement", label: "Measurement", placeholder: "Bust" },
  ],
};

/** A row's size range, in a chart with two ranges, such as Seamwork's 00-16 and 12-30. */
const rangeField = { field: "range" as const, label: "Size range", placeholder: "00-16" };

const cellId = (row: string, size: string) => `${row}\u0000${size}`;

/**
 * Editing a pattern's whole charts, on a computer (CAP-6, decision 0014).
 * Each chart is a grid of amounts, sizes across and one row per width or
 * measurement, with the sleeve photos beside it. Any amount can be changed,
 * cleared, or filled in; rows can be renamed, added, or removed; and sizes
 * can be added or removed across all the charts. The consistency checks mark
 * cells that need a look as the user types. Ticking "checked every entry"
 * saves the chart marked checked; otherwise it keeps its mark.
 */
export function ChartEditor({
  itemId,
  attributes,
  charts,
  marks,
  lists,
  photos,
}: {
  itemId: string;
  attributes: Attributes;
  charts: SleeveCharts;
  marks: Partial<Record<ChartKey, ChartCheck>>;
  lists: Lists;
  photos: string[];
}) {
  const router = useRouter();
  const keys = checkedCharts.filter((key) => (charts[key] as AnyEntry[]).length > 0);
  const measurementList = lists.measurement_type ?? [];
  const names: MeasurementNames = {
    label: (v) => measurementList.find((m) => m.value === v)?.label ?? v,
    value: (t) => measurementList.find((m) => m.label.toLowerCase() === t.toLowerCase() || m.value === t)?.value ?? t,
  };
  const [sizes, setSizes] = useState(() => sizeOrder(charts.body_measurement_chart, charts.yardage_chart, charts.finished_measurements));
  const [drafts, setDrafts] = useState(
    () => Object.fromEntries(keys.map((key) => [key, startChartDraft(key, charts[key] as AnyEntry[], sizes, names)])) as Record<ChartKey, ChartDraft>,
  );
  const [openRow, setOpenRow] = useState<{ chart: ChartKey; row: string } | null>(null);
  const [newSize, setNewSize] = useState("");
  const [newSizeBefore, setNewSizeBefore] = useState("");
  const [newSizeError, setNewSizeError] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Partial<Record<ChartKey, boolean>>>(() =>
    Object.fromEntries(keys.map((key) => [key, marks[key] === "checked"])),
  );
  const [bigPhoto, setBigPhoto] = useState<number | null>(photos.length > 0 ? 0 : null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const results = Object.fromEntries(keys.map((key) => [key, applyChartDraft(drafts[key], charts[key] as AnyEntry[], names)]));
  const errorCount = keys.reduce((n, key) => n + results[key].errors.length + results[key].rowErrors.length, 0);

  function eachDraft(change: (draft: ChartDraft) => ChartDraft) {
    setDrafts(Object.fromEntries(keys.map((key) => [key, change(drafts[key])])) as Record<ChartKey, ChartDraft>);
  }

  function addNewSize() {
    const error = sizeError(sizes, newSize);
    setNewSizeError(error);
    if (error) return;
    const size = newSize.trim();
    const before = newSizeBefore === "" ? null : newSizeBefore;
    eachDraft((d) => addSize(d, size, before));
    const at = before === null ? -1 : sizes.indexOf(before);
    setSizes(at < 0 ? [...sizes, size] : [...sizes.slice(0, at), size, ...sizes.slice(at)]);
    setNewSize("");
  }

  function dropSize(size: string) {
    eachDraft((d) => removeSize(d, size));
    setSizes(sizes.filter((s) => s !== size));
    if (newSizeBefore === size) setNewSizeBefore("");
  }

  async function save() {
    if (errorCount > 0) {
      setMessage(`Fix the ${errorCount === 1 ? "entry" : `${errorCount} entries`} marked in red first.`);
      return;
    }
    const next: Attributes = { ...attributes };
    let anything = false;
    for (const key of keys) {
      const saved = attributes[key] as SavedChart<unknown> | undefined;
      const mark: ChartCheck = ticked[key] ? "checked" : marks[key] === "checked" ? "spot_checked" : (marks[key] ?? "not_checked");
      if (!saved || (!results[key].changed && mark === marks[key])) continue;
      next[key] = { check: mark, entries: results[key].entries } satisfies SavedChart<unknown>;
      anything = true;
    }
    if (!anything) {
      router.push(`/items/${itemId}`);
      return;
    }
    setSaving(true);
    setMessage(null);
    const { error } = await createClient().from("items").update({ attributes: next }).eq("id", itemId);
    if (error) {
      setSaving(false);
      setMessage(`The charts weren't saved: ${error.message}`);
      return;
    }
    router.push(`/items/${itemId}`);
    router.refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-8">
        <p className="text-small text-muted">
          Compare the charts with the sleeve. Type over an amount to fix it, clear a box to remove it, or fill in an
          empty one. An amount without a unit takes its row&apos;s. Boxes outlined in red need a look. Nothing is saved
          until you tap Save charts.
        </p>

        {/* Sizes are shared by all the charts. */}
        <section className="flex flex-col gap-2">
          <h2 className="text-section">Sizes</h2>
          <ul className="flex flex-wrap gap-2">
            {sizes.map((size) => (
              <li key={size} className="flex items-center gap-1 rounded-full border border-line py-0.5 pl-3 pr-1 text-small">
                {size}
                <button
                  type="button"
                  onClick={() => dropSize(size)}
                  disabled={saving}
                  aria-label={`Remove size ${size} from every chart`}
                  title="Remove this size from every chart"
                  className="rounded-full px-1.5 text-muted hover:text-danger"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 text-small">
            <input
              value={newSize}
              onChange={(e) => {
                setNewSize(e.target.value);
                setNewSizeError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") addNewSize();
              }}
              placeholder="New size"
              aria-label="New size"
              disabled={saving}
              className="w-28 rounded border border-line bg-field px-2 py-1"
            />
            <select
              value={newSizeBefore}
              onChange={(e) => setNewSizeBefore(e.target.value)}
              aria-label="Where the new size goes"
              disabled={saving}
              className="rounded border border-line bg-field px-2 py-1"
            >
              <option value="">at the end</option>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  before {s}
                </option>
              ))}
            </select>
            <Button variant="secondary" size="small" onClick={addNewSize} disabled={saving}>
              Add size
            </Button>
          </div>
          <ErrorText>{newSizeError}</ErrorText>
          <p className="text-small text-subtle">A size with no amounts in any chart isn&apos;t kept when you save.</p>
        </section>

        {keys.map((key) => {
          const draft = drafts[key];
          const result = results[key];
          const rowLabel = (fields: RowFields) => labelOf(key, fields, charts) || "New row";
          // A missing size is shown on its empty box, not on the row's first entry as in the spot check.
          const flags = consistencyFlags(key, result.entries, sizes).filter((f) => !f.why.startsWith("This row has no amount"));
          const missing =
            key === "yardage_chart"
              ? draft.rows.flatMap((r) => {
                  // A row in a size range only needs that range's sizes.
                  const expected = sizesInRange(r.fields.range.trim(), result.entries, sizes);
                  const empty = expected.filter((s) => (r.cells[s] ?? "").trim() === "");
                  return empty.length > 0 && empty.length < expected.length ? [{ row: r.id, sizes: empty }] : [];
                })
              : [];
          const missingAt = new Set(missing.flatMap((m) => m.sizes.map((s) => cellId(m.row, s))));
          const flagAt = new Map(flags.map((f) => [cellId(result.rowOf[f.index], result.entries[f.index].size), f.why]));
          const errorAt = new Map(result.errors.map((e) => [cellId(e.row, e.size), e.message]));
          const rowErrorOf = new Map(result.rowErrors.map((e) => [e.row, e.message]));
          const labels = new Map(draft.rows.map((r) => [r.id, rowLabel(r.fields)]));
          // The Range field shows only in a chart with size ranges.
          const hasRanges = draft.rows.some((r) => r.fields.range.trim() !== "");
          const set = (next: ChartDraft) => setDrafts({ ...drafts, [key]: next });
          return (
            <section key={key} className="flex min-w-0 flex-col gap-2">
              <div>
                <h2 className="text-section">{chartNames[key]}</h2>
                <p className="text-small text-subtle">{markNames[marks[key] ?? "not_checked"]}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="text-small tabular-nums">
                  <thead>
                    <tr className="text-muted">
                      <th scope="col" className="sticky left-0 z-10 bg-background py-1 pr-2 text-left font-normal">
                        Size
                      </th>
                      {sizes.map((s) => (
                        <th key={s} scope="col" className="px-1 py-1 text-center font-normal">
                          {s}
                        </th>
                      ))}
                      <th scope="col" className="py-1 pl-2 text-left font-normal">
                        Unit
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.rows.map((row) => {
                      const open = openRow?.chart === key && openRow.row === row.id;
                      const rowError = rowErrorOf.get(row.id);
                      return (
                        <Fragment key={row.id}>
                          <tr className="border-t border-line-soft">
                            <th scope="row" className="sticky left-0 z-10 min-w-40 max-w-60 bg-background py-1 pr-2 text-left font-normal leading-snug">
                              <span className={rowError ? "text-danger" : undefined}>{labels.get(row.id)}</span>{" "}
                              <button
                                type="button"
                                onClick={() => setOpenRow(open ? null : { chart: key, row: row.id })}
                                disabled={saving}
                                aria-expanded={open}
                                aria-label={`${open ? "Close" : "Edit"} row ${labels.get(row.id)}`}
                                className="text-caption text-muted underline"
                              >
                                {open ? "Done" : "Edit row"}
                              </button>
                            </th>
                            {sizes.map((size) => {
                              const cell = cellId(row.id, size);
                              const problem = errorAt.get(cell) ?? flagAt.get(cell) ?? (missingAt.has(cell) ? "No amount for this size" : undefined);
                              return (
                                <td key={size} className="px-0.5 py-0.5">
                                  <input
                                    value={row.cells[size] ?? ""}
                                    onChange={(e) => set(setCell(draft, row.id, size, e.target.value))}
                                    aria-label={`${labels.get(row.id)}, size ${size}`}
                                    aria-invalid={errorAt.has(cell) || undefined}
                                    title={problem}
                                    autoComplete="off"
                                    disabled={saving}
                                    className={`w-20 rounded border bg-field px-1.5 py-1 text-right ${
                                      problem ? "border-danger ring-1 ring-danger" : "border-line"
                                    }`}
                                  />
                                </td>
                              );
                            })}
                            <td className="whitespace-nowrap py-1 pl-2 text-subtle">{unitLabel(row.unit)}</td>
                          </tr>
                          {open && (
                            <tr>
                              <td colSpan={sizes.length + 2} className="pb-3 pt-1">
                                <div className="flex flex-wrap items-end gap-3 rounded-lg bg-surface p-3">
                                  {[...rowFieldsOf[key], ...(hasRanges ? [rangeField] : [])].map(({ field, label, placeholder }) => (
                                    <label key={field} className="flex flex-col gap-1 text-caption text-muted">
                                      {label}
                                      <input
                                        value={row.fields[field]}
                                        onChange={(e) => set(setField(draft, row.id, field, e.target.value))}
                                        placeholder={placeholder}
                                        list={field === "measurement" && key === "body_measurement_chart" ? "measurement-names" : undefined}
                                        autoComplete="off"
                                        disabled={saving}
                                        className="w-36 rounded border border-line bg-field px-2 py-1 text-small text-foreground"
                                      />
                                    </label>
                                  ))}
                                  <Button
                                    variant="quietDanger"
                                    size="small"
                                    onClick={() => {
                                      set(removeRow(draft, row.id));
                                      setOpenRow(null);
                                    }}
                                    disabled={saving}
                                  >
                                    Remove row
                                  </Button>
                                </div>
                                {rowError && <p className="mt-1 text-small text-danger">{rowError}</p>}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div>
                <Button
                  variant="quiet"
                  size="small"
                  onClick={() => {
                    const added = addRow(draft);
                    set(added.draft);
                    setOpenRow({ chart: key, row: added.id });
                  }}
                  disabled={saving}
                >
                  + Add a row
                </Button>
              </div>

              {(result.errors.length > 0 || result.rowErrors.length > 0 || flags.length > 0 || missing.length > 0) && (
                <ul className="flex flex-col gap-0.5 text-small">
                  {result.rowErrors.map((e) => (
                    <li key={`r-${e.row}`} className="text-danger">
                      {labels.get(e.row)}: {e.message}
                    </li>
                  ))}
                  {result.errors.map((e) => (
                    <li key={`e-${e.row}-${e.size}`} className="text-danger">
                      {labels.get(e.row)}, size {e.size}: {e.message}
                    </li>
                  ))}
                  {missing.map((m) => (
                    <li key={`m-${m.row}`} className="text-danger">
                      {labels.get(m.row)}: no amount for size {m.sizes.join(", ")}
                    </li>
                  ))}
                  {flags.map((f) => (
                    <li key={`f-${f.index}`} className="text-danger">
                      {labels.get(result.rowOf[f.index])}, size {result.entries[f.index].size}: {f.why}
                    </li>
                  ))}
                </ul>
              )}

              <label className="flex items-center gap-2 text-body">
                <input
                  type="checkbox"
                  checked={ticked[key] ?? false}
                  onChange={(e) => setTicked({ ...ticked, [key]: e.target.checked })}
                  disabled={saving}
                  className="h-4 w-4"
                />
                I&apos;ve checked every entry in this chart against the sleeve
              </label>
            </section>
          );
        })}

        {/* Suggestions for body measurement names: the app's list. Others are kept as typed. */}
        <datalist id="measurement-names">
          {measurementList.map((m) => (
            <option key={m.value} value={m.label} />
          ))}
        </datalist>

        <div className="flex flex-col gap-2">
          <ErrorText>{message}</ErrorText>
          <div className="flex gap-2">
            <ButtonLink href={`/items/${itemId}`} variant="secondary">
              Cancel
            </ButtonLink>
            <Button onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save charts"}
            </Button>
          </div>
        </div>
      </div>

      {/* The sleeve photos, to compare with. Beside the charts on a wide screen. */}
      {photos.length > 0 && (
        <aside className="flex flex-col gap-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
          {bigPhoto !== null && (
            <a href={photos[bigPhoto]} target="_blank" rel="noopener noreferrer" title="Open full size">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photos[bigPhoto]} alt={`Photo ${bigPhoto + 1}`} className="w-full rounded-lg" />
            </a>
          )}
          <div className="flex flex-wrap gap-2">
            {photos.map((src, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setBigPhoto(i)}
                className="rounded-lg ring-primary aria-pressed:ring-2"
                aria-pressed={bigPhoto === i}
                aria-label={`Show photo ${i + 1}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-14 w-14 rounded-lg object-cover" />
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}

function unitLabel(u: string | null): string {
  return u && u in units ? units[u as UnitCode].label : (u ?? "");
}

/** A row's name from its fields, such as "Fabric, View A (Dress), 45" wide" or "Bust". */
function labelOf(key: ChartKey, f: RowFields, charts: SleeveCharts): string {
  const view = viewCaption(f.view.trim() || null, charts.views, { maxNameLength: 24 });
  const range = f.range.trim() ? `sizes ${f.range.trim()}` : null;
  if (key === "yardage_chart") {
    if (f.material.trim() === "" && f.width.trim() === "") return "";
    const width = f.width.trim() ? `${widthLabel({ text: f.width })} wide` : "no width";
    return [f.material.trim(), view, width, f.nap.trim(), range].filter(Boolean).join(", ");
  }
  if (key === "body_measurement_chart") return f.measurement.trim() ? [f.measurement.trim(), range].filter(Boolean).join(", ") : "";
  const name = [view, f.measurement.trim()].filter(Boolean).join(", ");
  return name ? [name, range].filter(Boolean).join(", ") : "";
}
