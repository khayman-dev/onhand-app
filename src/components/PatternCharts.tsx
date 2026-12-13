import type { ReactNode } from "react";
import type { SleeveCharts } from "@/core/ai/readPatternSleeve";
import { gridRows, sizeOrder, sizesInRange, widthLabel } from "@/core/attributes/chartGrid";
import { viewCaption } from "@/core/attributes/patternViews";
import type { Lists } from "@/core/attributes/types";
import { SizeChart } from "./SizeChart";

/**
 * A pattern's views, fabric recommendations, notions, and charts, laid out
 * like a sleeve. Fabric advice comes before the amounts. A chart with two
 * size ranges, such as 00-16 and 12-30, shows one table per range. Used on the test
 * page, on Add an item after a read, and on the item screen. Read-only:
 * charts are edited on a computer.
 */
export function PatternCharts({
  charts,
  lists,
  chartNote,
  chartNotes = {},
  headingLevel = "h2",
  parts = "all",
}: {
  charts: SleeveCharts;
  lists: Lists;
  /** Shown under each chart's heading. */
  chartNote?: string | null;
  /** Shown under one chart's heading, such as "Not checked yet", in place of chartNote. */
  chartNotes?: Partial<Record<"yardage_chart" | "body_measurement_chart" | "finished_measurements", string>>;
  headingLevel?: "h2" | "h3";
  /** "lists" for views, fabric advice, and notions only; "charts" for the three charts only. */
  parts?: "all" | "lists" | "charts";
}) {
  const lists_ = parts !== "charts";
  const charts_ = parts !== "lists";
  const measurementName = (value: string) => (lists.measurement_type ?? []).find((v) => v.value === value)?.label ?? value;
  // Every chart shares one set of size columns, in the sleeve's order.
  const sizes = sizeOrder(charts.body_measurement_chart, charts.yardage_chart, charts.finished_measurements);
  const view = (v: string | null) => viewCaption(v, charts.views, { maxNameLength: 24 });
  return (
    <div className="flex min-w-0 flex-col gap-6">
      {lists_ && charts.views.length > 0 && (
        <Section title="Views" headingLevel={headingLevel}>
          <ul>
            {charts.views.map((v) => (
              <li key={v.label + v.name}>
                {v.label}: {v.name}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {lists_ && charts.fabric_recommendations.length > 0 && (
        <Section title="Fabric recommendations" headingLevel={headingLevel}>
          <ul>
            {charts.fabric_recommendations.map((f, i) => (
              <li key={i}>
                {f.view ? `${view(f.view)}: ` : ""}
                {f.note}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {lists_ && charts.notions_required.length > 0 && (
        <Section title="Notions" headingLevel={headingLevel}>
          <ul>
            {charts.notions_required.map((n, i) => (
              <li key={i}>
                {n.view ? `${view(n.view)}: ` : ""}
                {n.note}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {charts_ && charts.yardage_chart.length > 0 && (
        <Section title="Yardage chart" note={chartNotes.yardage_chart ?? chartNote} headingLevel={headingLevel}>
          {groupsOf(charts.yardage_chart, (e) => `${e.material}|${e.view ?? ""}|${e.size_range ?? ""}`).map((rows) => {
            // A nap note every row shares goes in the title, so rows just name the width.
            const naps = new Set(rows.map((e) => e.nap ?? ""));
            const sharedNap = naps.size === 1 ? [...naps][0] : null;
            const width = (e: (typeof rows)[number]) => widthLabel(e.fabric_width);
            const range = rows[0].size_range;
            const rangeSizes = sizesInRange(range, charts.yardage_chart, sizes);
            return (
              <SizeChart
                key={`${rows[0].material}|${rows[0].view ?? ""}|${range ?? ""}`}
                title={[rows[0].material, view(rows[0].view), sharedNap, range ? `sizes ${range}` : null].filter(Boolean).join(", ")}
                sizes={rangeSizes}
                rows={gridRows(rows, rangeSizes, (e) => (sharedNap !== null ? width(e) : [width(e), e.nap].filter(Boolean).join(", ")))}
              />
            );
          })}
        </Section>
      )}

      {charts_ && charts.body_measurement_chart.length > 0 && (
        <Section title="Body measurements" note={chartNotes.body_measurement_chart ?? chartNote} headingLevel={headingLevel}>
          {groupsOf(charts.body_measurement_chart, (e) => e.size_range ?? "").map((rows) => {
            const range = rows[0].size_range;
            const rangeSizes = sizesInRange(range, charts.body_measurement_chart, sizes);
            return (
              <SizeChart
                key={range ?? ""}
                title={range ? `Sizes ${range}` : null}
                sizes={rangeSizes}
                rows={gridRows(rows, rangeSizes, (e) => measurementName(e.measurement_type))}
              />
            );
          })}
        </Section>
      )}

      {charts_ && charts.finished_measurements.length > 0 && (
        <Section title="Finished garment measurements" note={chartNotes.finished_measurements ?? chartNote} headingLevel={headingLevel}>
          {groupsOf(charts.finished_measurements, (e) => e.size_range ?? "").map((rows) => {
            const range = rows[0].size_range;
            const rangeSizes = sizesInRange(range, charts.finished_measurements, sizes);
            return (
              <SizeChart
                key={range ?? ""}
                title={range ? `Sizes ${range}` : null}
                sizes={rangeSizes}
                rows={gridRows(rows, rangeSizes, (e) => (e.view ? `${e.view} ${e.measurement}` : e.measurement))}
              />
            );
          })}
        </Section>
      )}
    </div>
  );
}

function Section({
  title,
  note,
  headingLevel,
  children,
}: {
  title: string;
  note?: string | null;
  headingLevel: "h2" | "h3";
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      {headingLevel === "h2" ? <h2 className="text-section">{title}</h2> : <h3 className="text-body font-medium">{title}</h3>}
      {note && <p className="-mt-1 text-small text-subtle">{note}</p>}
      {children}
    </section>
  );
}

/** Rows grouped by key, in the order first read. */
function groupsOf<T>(rows: T[], key: (row: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return [...groups.values()];
}
