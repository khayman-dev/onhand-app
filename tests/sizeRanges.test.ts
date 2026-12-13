import { describe, expect, it } from "vitest";
import type { AttributeDefinition, Lists } from "@/core/attributes/types";
import type { BodyMeasurementEntry, YardageEntry } from "@/core/ai/readPatternSleeve";
import { checkSleeve, sizeRanges, sleevePrompt, sleeveSchema } from "@/core/ai/readPatternSleeve";
import { gridRows, sizeOrder, sizesInRange } from "@/core/attributes/chartGrid";
import { applyChartDraft, setCell, setField, startChartDraft } from "@/core/capture/chartEdit";
import { consistencyFlags, startSpotCheck } from "@/core/capture/spotCheck";
import { parseChartAmount } from "@/core/units/parse";

// Size range labels: a chart with two size ranges that share sizes, such as
// 00-16 and 12-30, keeps each entry's range (product owner, 2026-12-07).
// Sample data only (OSS-3).

const def = (d: Partial<AttributeDefinition> & Pick<AttributeDefinition, "key" | "label" | "dataType">): AttributeDefinition => ({
  isMultiValue: false,
  listKey: null,
  allowedUnits: null,
  config: {},
  ...d,
});
const definitions = [
  def({ key: "sizes", label: "Sizes", dataType: "text", isMultiValue: true }),
  def({ key: "yardage_chart", label: "Yardage chart", dataType: "structured", isMultiValue: true }),
  def({ key: "body_measurement_chart", label: "Body measurement chart", dataType: "structured", isMultiValue: true, config: { measurement_type_list: "measurement_type" } }),
  def({ key: "finished_measurements", label: "Finished garment measurements", dataType: "structured", isMultiValue: true }),
];
const lists: Lists = {
  measurement_type: [{ id: "1", listKey: "measurement_type", value: "bust", label: "Bust", isOwn: false }],
};

const bodyRow = (size_range: string, size: string, amount: string) => ({ size_range, size, measurement: "Bust", amount, unit: "in" });
const yardRow = (size_range: string, size: string, amount: string) => ({
  material: "Fabric", view: "", fabric_width: '45"', nap: "", size_range, size, amount, unit: "yd",
});

describe("reading a chart with two size ranges", () => {
  it("asks for each entry's size range", () => {
    const simple = definitions.filter((d) => d.key === "sizes");
    const schema = sleeveSchema(simple) as { properties: Record<string, { items: { required: string[] } }> };
    for (const key of ["yardage_chart", "body_measurement_chart", "finished_measurements"]) {
      expect(schema.properties[key].items.required).toContain("size_range");
    }
    expect(sleevePrompt(simple, lists)).toContain("size_range");
  });

  it("keeps the label on every entry, and both readings of a shared size", () => {
    const result = checkSleeve(
      {
        values: [],
        notes: "",
        body_measurement_chart: [
          bodyRow("00-16", "12", "38"),
          bodyRow("00-16", "14", "40"),
          bodyRow("12-30", "12", "39"),
          bodyRow("12-30", "14", "41"),
        ],
        yardage_chart: [yardRow("00-16", "12", "2 1/4"), yardRow("00-16", "14", "2 3/8"), yardRow("12-30", "12", "2 1/2"), yardRow("12-30", "14", "2 5/8")],
        finished_measurements: [],
      },
      definitions,
      lists,
    );
    expect(result.charts.body_measurement_chart.map((e) => [e.size_range, e.size, e.original_text])).toEqual([
      ["00-16", "12", "38 in"],
      ["00-16", "14", "40 in"],
      ["12-30", "12", "39 in"],
      ["12-30", "14", "41 in"],
    ]);
    expect(sizeRanges(result.charts.yardage_chart)).toEqual(["00-16", "12-30"]);
    // Two amounts for size 12 with the same width, one per range, aren't a problem.
    expect(result.toCheck).toEqual([]);
  });

  it("leaves the label out when a chart has one range", () => {
    const result = checkSleeve(
      { values: [], notes: "", body_measurement_chart: [bodyRow("00-16", "12", "38"), bodyRow("", "14", "40")], yardage_chart: [] },
      definitions,
      lists,
    );
    expect(result.charts.body_measurement_chart.map((e) => "size_range" in e)).toEqual([false, false]);
  });

  it("names the range in a note about an entry", () => {
    const result = checkSleeve(
      { values: [], notes: "", yardage_chart: [yardRow("00-16", "12", "lots"), yardRow("12-30", "12", "2 1/2")] },
      definitions,
      lists,
    );
    expect(result.toCheck).toEqual(['Fabric, sizes 00-16, size 12: "lots yd" couldn\'t be read as an amount.']);
  });
});

const body = (size_range: string, size: string, text: string): BodyMeasurementEntry => {
  const p = parseChartAmount(text)!;
  return { size, measurement_type: "bust", size_range, amount: p.amount, amount_min: p.amount_min, unit: p.unit, original_text: text };
};
const yard = (size_range: string, size: string, text: string): YardageEntry => {
  const p = parseChartAmount(text)!;
  return { size, view: null, material: "Fabric", nap: null, fabric_width: { amount: 45, unit: "in", text: "45 in" }, size_range, amount: p.amount, unit: p.unit, original_text: text };
};
// Range 00-16 is 10 to 16; range 12-30 is 12 to 20. Each range has its own, smaller, cup.
const bodyChart = [
  body("00-16", "10", "36 in"),
  body("00-16", "12", "38 in"),
  body("00-16", "14", "40 in"),
  body("00-16", "16", "42 in"),
  body("12-30", "12", "39 in"),
  body("12-30", "14", "41 in"),
  body("12-30", "16", "43 in"),
  body("12-30", "18", "45 in"),
  body("12-30", "20", "47 in"),
];
const yardChart = [
  yard("00-16", "10", "2 yd"),
  yard("00-16", "12", "2 1/8 yd"),
  yard("00-16", "14", "2 1/4 yd"),
  yard("00-16", "16", "2 3/8 yd"),
  yard("12-30", "12", "2 1/4 yd"),
  yard("12-30", "14", "2 3/8 yd"),
  yard("12-30", "16", "2 1/2 yd"),
  yard("12-30", "18", "2 5/8 yd"),
  yard("12-30", "20", "2 3/4 yd"),
];
const sizes = sizeOrder(bodyChart, yardChart);

describe("the sizes in a range", () => {
  it("are the sizes its entries have, in the chart's order", () => {
    expect(sizes).toEqual(["10", "12", "14", "16", "18", "20"]);
    expect(sizesInRange("00-16", bodyChart, sizes)).toEqual(["10", "12", "14", "16"]);
    expect(sizesInRange("12-30", bodyChart, sizes)).toEqual(["12", "14", "16", "18", "20"]);
    expect(sizesInRange(null, bodyChart, sizes)).toEqual(sizes);
  });

  it("lay out each range as its own rows, with a cell for each shared size", () => {
    const range = sizesInRange("12-30", bodyChart, sizes);
    const rows = gridRows(bodyChart.filter((e) => e.size_range === "12-30"), range, () => "Bust");
    expect(rows).toEqual([{ label: "Bust", unit: "in", cells: ["39", "41", "43", "45", "47"] }]);
  });
});

describe("spot-checking a chart with two size ranges", () => {
  it("checks each range as its own row: a shared size isn't a drop, and a range isn't missing the other's sizes", () => {
    expect(consistencyFlags("body_measurement_chart", bodyChart, sizes)).toEqual([]);
    expect(consistencyFlags("yardage_chart", yardChart, sizes)).toEqual([]);
  });

  it("still flags a size missing within a range", () => {
    const missing = yardChart.filter((e) => !(e.size_range === "12-30" && e.size === "16"));
    expect(consistencyFlags("yardage_chart", missing, sizes)).toEqual([{ index: 4, why: "This row has no amount for size 16" }]);
  });

  it("picks one entry per chart", () => {
    const check = startSpotCheck({
      views: [],
      yardage_chart: yardChart,
      body_measurement_chart: bodyChart,
      finished_measurements: [],
      fabric_recommendations: [],
      notions_required: [],
    });
    expect(check.items.map((i) => [i.chart, i.reason])).toEqual([
      ["yardage_chart", "spot"],
      ["body_measurement_chart", "spot"],
    ]);
  });
});

describe("editing a chart with two size ranges", () => {
  const draft = startChartDraft("body_measurement_chart", bodyChart, sizes);

  it("keeps each range as its own row", () => {
    expect(draft.rows.map((r) => r.fields.range)).toEqual(["00-16", "12-30"]);
    expect(draft.rows[1].cells["12"]).toBe("39 in");
  });

  it("changes an amount in one range only", () => {
    const result = applyChartDraft(setCell(draft, draft.rows[1].id, "12", "39 1/2 in"), bodyChart);
    expect(result.errors).toEqual([]);
    expect(result.entries.filter((e) => e.size === "12").map((e) => [e.size_range, e.original_text])).toEqual([
      ["00-16", "38 in"],
      ["12-30", "39 1/2 in"],
    ]);
  });

  it("renames a range, and refuses two rows with the same name", () => {
    const renamed = applyChartDraft(setField(draft, draft.rows[1].id, "range", "D cup"), bodyChart);
    expect(sizeRanges(renamed.entries)).toEqual(["00-16", "D cup"]);
    const same = applyChartDraft(setField(draft, draft.rows[1].id, "range", "00-16"), bodyChart);
    expect(same.rowErrors).toHaveLength(1);
  });
});
