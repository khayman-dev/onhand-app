"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Chip } from "@/components/Chip";
import type { BodyMeasurementEntry, YardageEntry } from "@/core/ai/readPatternSleeve";
import type { PatternView } from "@/core/attributes/patternViews";
import type { SelectedSizes, Selection } from "@/modules/projects/rules/yardage";
import { suggestSizes, type PersonMeasurement, type SizeRules } from "@/modules/projects/rules/size";
import { sameGroup, type SavedSizes } from "@/modules/projects/projects/patterns";
import { garmentGroups, garmentsForViews, groupSuggested, viewGarments } from "./garments";
import { ViewPicker, Yardage } from "./Yardage";
import { chartSlice, comparedText, fittingText, listText, noteText, type ChartSlice } from "./explain";

export type SizePerson = { id: string; name: string };

type Props = {
  people: SizePerson[];
  measurements: Record<string, PersonMeasurement[]>;
  chart: BodyMeasurementEntry[];
  /** Whether the body measurement chart is still saved as read, not checked (decision 0014). */
  chartNotChecked: boolean;
  garmentTypes: string[];
  /** Garment type values and labels, to name the garment each size is for. */
  garmentLabels: { value: string; label: string }[];
  /** Measurement type values and labels, in the list's order. */
  types: { value: string; label: string }[];
  rules: SizeRules;
  /** The pattern's sizes to choose from when it has no body measurement chart. */
  patternSizes: string[];
  yardageChart: YardageEntry[];
  views: PatternView[];
  /** All the pattern's sizes in order, to read size groups such as "6-22" in the yardage chart. */
  sizeOrder: string[];
  /** Shown under the person, such as a project's copy of their measurements. */
  afterPerson?: ReactNode;
  /**
   * Shown at the end, given the sizes and views chosen, such as the fabric in
   * the stash for them (MATCH-8). The selection is null before sizes can be
   * chosen, such as when no person is chosen yet.
   */
  after?: (selection: Selection | null, views: string[]) => ReactNode;
  /**
   * In a project, the screen above keeps the choices (PROJ-12, PROJ-13):
   * the person, and the sizes and views saved before. Without these, nothing
   * is saved.
   */
  saving?: {
    personId: string | null;
    onPersonChange: (id: string) => void;
    /** Where the measurements come from, such as "the measurements copied into this project on Dec 14, 2026". */
    measurementsFrom: string;
    sizes: SavedSizes[];
    onSizesChange: (sizes: SavedSizes[]) => void;
    views: string[];
    onViewsChange: (views: string[]) => void;
  };
};

/**
 * Choose a person and see the sizes suggested from their current
 * measurements, with the reason for each (SIZE-1, SIZE-2). Suggested sizes
 * start selected, and the user can change them (SIZE-3).
 */
export function SizeSuggestions(props: Props) {
  const { people, measurements, chart, rules, saving } = props;
  const [ownPersonId, setOwnPersonId] = useState<string | null>(people.length === 1 ? people[0].id : null);
  const personId = saving ? saving.personId : ownPersonId;
  const setPersonId = saving ? saving.onPersonChange : setOwnPersonId;
  const person = people.find((p) => p.id === personId) ?? null;

  // The views being made come first: they decide which garments need a size, the yardage, and the fabric.
  const [views, setViews] = useState<string[]>(() => (saving?.views ?? []).filter((l) => props.views.some((v) => v.label === l)));
  const toggleView = (label: string) => {
    const next = views.includes(label) ? views.filter((x) => x !== label) : [...views, label];
    setViews(next);
    saving?.onViewsChange(next);
  };
  const garmentTypes = useMemo(
    () => garmentsForViews(props.garmentTypes, props.views, views, props.garmentLabels),
    [props.garmentTypes, props.views, views, props.garmentLabels],
  );
  const viewPicker = <ViewPicker views={props.views} chosen={views} onToggle={toggleView} />;

  const label = (type: string) => props.types.find((t) => t.value === type)?.label ?? type;
  const knownTypes = useMemo(() => props.types.map((t) => t.value), [props.types]);

  const suggestion = useMemo(
    () =>
      person
        ? suggestSizes({ chart, garmentTypes, person: measurements[person.id] ?? [], knownTypes, rules })
        : null,
    [person, chart, garmentTypes, measurements, knownTypes, rules],
  );

  const garmentLabel = (g: string) => props.garmentLabels.find((t) => t.value === g)?.label ?? g;
  // On a pattern with more than one garment, such as a wardrobe, each reason names its garments.
  const forGarments = (type: string) =>
    garmentTypes.length > 1 && suggestion?.result === "suggested"
      ? (suggestion.pickedFor[type] ?? []).map(garmentLabel)
      : [];

  const yardage = (selection: Selection) => (
    <Yardage
      chart={props.yardageChart}
      views={props.views}
      sizeOrder={props.sizeOrder}
      selection={selection}
      chosen={views}
      after={props.after ? (chosen) => props.after?.(selection, chosen) : undefined}
    />
  );

  // On a pattern with garments sized differently, such as a jacket by bust and
  // pants by hip, each garment gets its own sizes, and each view's yardage
  // follows the garment its name matches.
  const groups = suggestion?.result === "suggested" && garmentTypes.length > 1 ? garmentGroups(garmentTypes, suggestion.pickedFor) : [];
  const byGarment = groups.length > 1;
  const pickerGroups: Group[] =
    suggestion?.result === "suggested"
      ? (byGarment ? groups : [null]).flatMap((gg) =>
          suggestion.ranges.map((r) => {
            const range = suggestion.ranges.length > 1 ? r.range : null;
            return {
              key: `${gg?.key ?? ""}|${range ?? ""}`,
              garments: gg?.garments ?? null,
              title: [gg ? listText(gg.garments.map(garmentLabel)) : null, range ? `sizes ${range}` : null].filter(Boolean).join(", ") || null,
              range,
              sizes: chartSizes(chart, r.range),
              suggested: gg ? groupSuggested(gg, r) : r.sizes,
            };
          }),
        )
      : [];
  const patternGarments = props.garmentLabels.filter((g) => props.garmentTypes.includes(g.value));
  const selectionOf = (picked: Group[], chosen: Record<string, string[]>): Selection => {
    const perRange = (gs: Group[]): SelectedSizes[] => {
      const ranges = [...new Set(gs.map((g) => g.range))];
      return ranges.map((range) => ({
        range,
        sizes: [...new Set(gs.filter((g) => g.range === range).flatMap((g) => g.sizes.filter((s) => (chosen[g.key] ?? []).includes(s))))],
      }));
    };
    const all = perRange(picked);
    if (!picked.some((g) => g.garments)) return { all };
    const byView: Record<string, SelectedSizes[]> = {};
    for (const v of props.views) {
      const its = viewGarments(v.name, patternGarments);
      const matched = picked.filter((g) => g.garments?.some((x) => its.includes(x)));
      if (matched.length > 0) byView[v.label] = perRange(matched);
    }
    return { all, byView };
  };

  if (chart.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {viewPicker}
        <p>This pattern has no body measurement chart, so the app can&rsquo;t suggest a size. Choose one yourself.</p>
        <SizePicker
          key="none"
          groups={[{ key: "", garments: null, title: null, range: null, sizes: props.patternSizes, suggested: [] }]}
          after={(picked, chosen) => yardage(selectionOf(picked, chosen))}
          saved={saving?.sizes}
          onChange={saving?.onSizesChange}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {viewPicker}
      {people.length === 0 ? (
        <p>
          Add the person you&rsquo;re sewing for, with their measurements, to see a suggested size.{" "}
          <Link href="/people/new" className="underline">
            Add a person
          </Link>
        </p>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-label text-muted">Who is it for?</h2>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Person">
            {people.map((p) => (
              <Chip key={p.id} kind="radio" size="medium" selected={p.id === personId} onClick={() => setPersonId(p.id)}>
                {p.name}
              </Chip>
            ))}
          </div>
        </section>
      )}

      {props.afterPerson}

      {props.chartNotChecked && (
        <p className="rounded-xl border border-line bg-surface p-3 text-small">
          This pattern&rsquo;s body measurement chart is saved as read, not checked yet. Spot-check it on the pattern
          before you rely on these sizes.
        </p>
      )}

      {person && suggestion?.result === "suggested" && (
        <>
          {suggestion.measurements.length === 0 ? (
            <p>The chart doesn&rsquo;t give bust or hip, so the app can&rsquo;t suggest a size. Choose one yourself.</p>
          ) : (
            <p className="text-small text-muted">
              Picked by {listText(suggestion.measurements.map((m) => lower(label(m))))}, from{" "}
              {saving ? saving.measurementsFrom : `${person.name}’s current measurements`}. A suggestion is a starting point. It doesn&rsquo;t allow for ease, style, or how you like
              it to fit.
            </p>
          )}

          {suggestion.personMissing.length > 0 && (
            <p className="text-small">
              {person.name} has no {listText(suggestion.personMissing.map((m) => lower(label(m))))} recorded, so{" "}
              {suggestion.personMissing.length === 1 ? "it isn't" : "they aren't"} compared.{" "}
              <Link href={`/people/${person.id}/measure`} className="underline">
                Record measurements
              </Link>
            </p>
          )}

          {suggestion.ranges.map((r) => (
            <section key={r.range ?? ""} className="flex flex-col gap-2">
              {suggestion.ranges.length > 1 && <h2 className="text-label">Sizes {r.range}</h2>}
              <p className="text-body">
                {r.sizes.length === 0 ? (
                  "No size suggested."
                ) : (
                  <>
                    Suggested: <strong>{listText(r.sizes)}</strong>
                  </>
                )}
              </p>
              {(r.compared.length > 0 || r.notes.length > 0) && (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-small">
                  {r.compared.map((c) => (
                    <li key={c.measurementType}>{comparedText(c, label, forGarments(c.measurementType))}</li>
                  ))}
                  {r.notes.map((n) => (
                    <li key={`${n.kind}-${n.measurementType}`}>{noteText(n, label)}</li>
                  ))}
                </ul>
              )}
              {r.fitting.length > 0 && (
                <div className="text-small">
                  <p className="text-muted">To adjust in fitting:</p>
                  <ul className="flex list-disc flex-col gap-1 pl-5">
                    {r.fitting.map((f) => (
                      <li key={f.measurementType}>{fittingText(f, label)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ))}

          {suggestion.ranges.map((r) => {
            const slice = chartSlice(
              chart.filter((e) => (e.size_range || null) === r.range),
              r,
              // Always in the same order, such as bust, waist, hip.
              [...suggestion.measurements, ...suggestion.fittingMeasurements].sort(
                (a, b) => shownRank(a, rules.shownOrder) - shownRank(b, rules.shownOrder),
              ),
              [],
              measurements[person.id] ?? [],
            );
            return slice ? (
              <ChartPart
                key={`chart-${r.range ?? ""}`}
                title={suggestion.ranges.length > 1 ? `Where ${person.name} is on the chart, sizes ${r.range}` : `Where ${person.name} is on the chart`}
                personName={person.name}
                slice={slice}
                suggested={r.sizes}
                label={label}
              />
            ) : null;
          })}

          {suggestion.unknownNames.length > 0 && (
            <p className="text-small text-muted">
              The chart also lists {listText(suggestion.unknownNames.map((n) => `“${n}”`))}, which the app doesn&rsquo;t
              match to a measurement. Check what the pattern means by{" "}
              {suggestion.unknownNames.length === 1 ? "it" : "them"}.
            </p>
          )}

          <SizePicker
            // Other views can mean other garments to size, so the picker starts again from their suggestions.
            key={`${person.id}|${garmentTypes.join(",")}`}
            groups={pickerGroups}
            after={(picked, chosen) => yardage(selectionOf(picked, chosen))}
            saved={saving?.sizes}
            onChange={saving?.onSizesChange}
          />
        </>
      )}

      {!(person && suggestion?.result === "suggested") && props.after?.(null, views)}
    </div>
  );
}

/**
 * Part of the body measurement chart, with the person's measurements beside
 * it: the suggested sizes are shaded, and the value each measurement fits is
 * in bold, so the user can see where they fall.
 */
function ChartPart({
  title,
  personName,
  slice,
  suggested,
  label,
}: {
  title: string;
  personName: string;
  slice: ChartSlice;
  suggested: string[];
  label: (type: string) => string;
}) {
  const shade = (size: string) => (suggested.includes(size) ? "bg-surface" : "");
  const sticky = "sticky left-0 z-10 bg-background pr-2";
  return (
    <section className="flex min-w-0 max-w-full flex-col gap-1">
      <h2 className="text-label text-muted">{title}</h2>
      <div className="relative overflow-x-auto">
        <table className="text-small tabular-nums">
          <thead>
            <tr className="text-muted">
              <th scope="col" className={`${sticky} py-1 text-left font-normal`}>
                Size
              </th>
              <th scope="col" className="border-r border-line-soft px-2 py-1 text-right font-normal">
                {personName}
              </th>
              {slice.sizes.map((s) => (
                <th key={s} scope="col" className={`px-2 py-1 text-right ${suggested.includes(s) ? "font-semibold text-foreground" : "font-normal"} ${shade(s)}`}>
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.rows.map((row) => (
              <tr key={row.measurementType} className="border-t border-line-soft">
                <th scope="row" className={`${sticky} min-w-20 max-w-32 py-1 text-left font-normal leading-snug`}>
                  {label(row.measurementType)}
                </th>
                <td className="whitespace-nowrap border-r border-line-soft px-2 py-1 text-right">
                  {row.person ?? <span className="text-subtle">–</span>}
                </td>
                {row.cells.map((c, i) => {
                  const size = slice.sizes[i];
                  return (
                    <td key={size} className={`whitespace-nowrap px-2 py-1 text-right ${shade(size)} ${row.fits === size ? "font-semibold" : ""}`}>
                      {c ?? <span className="text-subtle">–</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-caption text-subtle">
        Suggested sizes are shaded. Bold is the size each measurement fits.
      </p>
    </section>
  );
}

type Group = {
  key: string;
  /** The garments these sizes are for, on a pattern with garments sized differently. */
  garments: string[] | null;
  /** Shown above the chips, such as "Jacket and top" or "sizes 12-30". */
  title: string | null;
  range: string | null;
  sizes: string[];
  suggested: string[];
};

/**
 * The sizes to make: the suggested ones start selected, and any can be
 * changed (SIZE-3). In a project, sizes saved before start selected
 * instead, and each change is passed to `onChange` to save (PROJ-12).
 * Then `after`, such as the yardage, given the sizes selected in each group.
 */
function SizePicker({
  groups,
  after,
  saved,
  onChange,
}: {
  groups: Group[];
  after: (groups: Group[], chosen: Record<string, string[]>) => ReactNode;
  saved?: SavedSizes[];
  onChange?: (sizes: SavedSizes[]) => void;
}) {
  const [selected, setSelected] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      groups.map((g) => {
        const before = saved && saved.length > 0 ? saved.find((x) => sameGroup(x, g)) : undefined;
        return [g.key, before ? before.sizes.filter((size) => g.sizes.includes(size)) : g.suggested];
      }),
    ),
  );
  if (groups.every((g) => g.sizes.length === 0)) return <>{after(groups, selected)}</>;
  const toggle = (key: string, size: string) => {
    const now = selected[key] ?? [];
    const next = { ...selected, [key]: now.includes(size) ? now.filter((x) => x !== size) : [...now, size] };
    setSelected(next);
    onChange?.(groups.map((g) => ({ garments: g.garments, range: g.range, sizes: g.sizes.filter((x) => (next[g.key] ?? []).includes(x)) })));
  };

  return (
    <>
      <section className="flex flex-col gap-2 border-t border-line-soft pt-4">
        <h2 className="text-label text-muted">Sizes to make</h2>
        <p className="text-caption text-subtle">
          {onChange
            ? `${saved && saved.length > 0 ? "" : groups.some((g) => g.suggested.length > 0) ? "Suggested sizes are selected. " : ""}Tap a size to change. Your choice is saved with this project.`
            : `${groups.some((g) => g.suggested.length > 0) ? "Suggested sizes are selected. " : ""}Tap a size to change. To keep a choice, add the pattern to a project and choose its sizes there.`}
        </p>
        {groups.map((g) => (
          <div key={g.key} className="flex flex-col gap-1">
            {g.title && <p className="text-small text-muted">{g.title.charAt(0).toUpperCase() + g.title.slice(1)}</p>}
            <div className="flex flex-wrap gap-2" role="group" aria-label={g.title ? `Sizes, ${g.title}` : "Sizes"}>
              {g.sizes.map((size) => (
                <Chip
                  key={size}
                  kind="checkbox"
                  selected={(selected[g.key] ?? []).includes(size)}
                  onClick={() => toggle(g.key, size)}
                >
                  {size}
                </Chip>
              ))}
            </div>
          </div>
        ))}
      </section>
      {after(groups, selected)}
    </>
  );
}

function shownRank(type: string, order: readonly string[]): number {
  const i = order.indexOf(type);
  return i === -1 ? order.length : i;
}

/** A range's sizes in chart order. */
function chartSizes(chart: BodyMeasurementEntry[], range: string | null): string[] {
  const sizes: string[] = [];
  for (const e of chart) {
    if ((e.size_range || null) === range && !sizes.includes(e.size)) sizes.push(e.size);
  }
  return sizes;
}

function lower(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
