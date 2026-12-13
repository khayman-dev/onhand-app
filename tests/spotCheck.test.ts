import { describe, expect, it } from "vitest";
import type { SleeveCharts, YardageEntry } from "@/core/ai/readPatternSleeve";
import { chartChecks, confirmCheck, consistencyFlags, pickSpotEntry, setCheckText, startSpotCheck } from "@/core/capture/spotCheck";
import { parseChartAmount } from "@/core/units/parse";

// Sample data only (OSS-3).
const sizes = ["6", "8", "10", "12", "14"];
const yard = (size: string, text: string, width = 45): YardageEntry => {
  const p = parseChartAmount(text)!;
  return { size, view: "A", material: "Fabric", nap: null, fabric_width: { amount: width, unit: "in", text: `${width} in` }, amount: p.amount, unit: p.unit, original_text: text };
};
const body = (size: string, measurement_type: string, text: string) => {
  const p = parseChartAmount(text)!;
  return { size, measurement_type, amount: p.amount, amount_min: p.amount_min, unit: p.unit, original_text: text };
};
const good45 = ["2 5/8 yd", "2 5/8 yd", "2 3/4 yd", "2 3/4 yd", "3 yd"].map((t, i) => yard(sizes[i], t));
const charts = (yardage: YardageEntry[]): SleeveCharts => ({
  views: [],
  yardage_chart: yardage,
  body_measurement_chart: ["30 1/2 in", "31 1/2 in", "32 1/2 in", "34 in", "36 in"].map((t, i) => body(sizes[i], "bust", t)),
  finished_measurements: [],
  fabric_recommendations: [],
  notions_required: [],
});

describe("consistencyFlags (decision 0014)", () => {
  it("passes a chart whose amounts rise with size", () => {
    expect(consistencyFlags("yardage_chart", good45, sizes)).toEqual([]);
  });

  it("flags an amount that drops as sizes go up, such as 2 3/8 read for 2 5/8", () => {
    const wrong = good45.map((e) => (e.size === "8" ? yard("8", "2 3/8 yd") : e));
    expect(consistencyFlags("yardage_chart", wrong, sizes)).toEqual([{ index: 1, why: "Less than size 6, though sizes go up" }]);
  });

  it("flags a unit that differs from its row, and an unlikely amount", () => {
    const mixed = [body("6", "bust", "30 in"), body("8", "bust", "31 in"), body("10", "bust", "82 cm"), body("12", "bust", "330 in")];
    expect(consistencyFlags("body_measurement_chart", mixed, sizes)).toEqual([
      { index: 2, why: "A different unit from the rest of its row" },
      { index: 3, why: "An unlikely amount" },
    ]);
  });

  it("flags a yardage row missing a size the pattern has", () => {
    expect(consistencyFlags("yardage_chart", good45.slice(0, 4), sizes)).toEqual([
      { index: 0, why: "This row has no amount for size 14" },
    ]);
  });

  it("doesn't flag a row for a size group such as 6-22 that another chart has, and lets a group cover its sizes", () => {
    const order = ["6", "8", "10", "12", "14", "6-14"];
    expect(consistencyFlags("yardage_chart", good45, order)).toEqual([]);
    expect(consistencyFlags("yardage_chart", [yard("6-14", "3 yd")], order)).toEqual([]);
  });
});

describe("pickSpotEntry", () => {
  it("picks the middle size of the longest row, skipping flagged entries", () => {
    expect(pickSpotEntry("yardage_chart", good45, sizes, new Set())).toBe(2);
    expect(pickSpotEntry("yardage_chart", good45, sizes, new Set([2]))).toBe(3);
    expect(pickSpotEntry("yardage_chart", [], sizes, new Set())).toBeNull();
  });
});

describe("the spot check", () => {
  it("asks about one entry per chart, plus every flagged entry", () => {
    const check = startSpotCheck(charts(good45.map((e) => (e.size === "8" ? yard("8", "2 3/8 yd") : e))));
    expect(check.items.map((i) => [i.chart, i.reason, i.index])).toEqual([
      ["yardage_chart", "spot", 2],
      ["yardage_chart", "flag", 1],
      ["body_measurement_chart", "spot", 2],
    ]);
  });

  it("saves a chart as spot-checked only once all its entries to check are confirmed", () => {
    const start = startSpotCheck(charts(good45));
    expect(chartChecks(start)).toEqual({ yardage_chart: "not_checked", body_measurement_chart: "not_checked", finished_measurements: "not_checked" });
    const { check } = confirmCheck(start, 0, charts(good45));
    expect(chartChecks(check)).toMatchObject({ yardage_chart: "spot_checked", body_measurement_chart: "not_checked" });
  });

  it("applies a correction, keeping the text typed (UNIT-1)", () => {
    const c = charts(good45);
    const typed = setCheckText(startSpotCheck(c), 0, "2 7/8 yd");
    const { check, charts: fixed } = confirmCheck(typed, 0, c);
    expect(fixed.yardage_chart[2]).toMatchObject({ amount: 2.875, unit: "yd", original_text: "2 7/8 yd" });
    expect(check.items[0]).toMatchObject({ status: "confirmed", error: null });
    expect(c.yardage_chart[2].original_text).toBe("2 3/4 yd"); // The read itself is unchanged.
  });

  it("refuses a correction that isn't an amount", () => {
    const c = charts(good45);
    const { check, charts: same } = confirmCheck(setCheckText(startSpotCheck(c), 0, "lots"), 0, c);
    expect(check.items[0]).toMatchObject({ status: "open", error: expect.stringContaining("Enter an amount") });
    expect(same).toBe(c);
  });
});

describe("startSpotCheck for some charts only", () => {
  it("checks only the charts asked for, such as those a saved pattern hasn't checked", () => {
    const check = startSpotCheck(charts(good45), ["body_measurement_chart"]);
    expect(check.items.map((i) => i.chart)).toEqual(["body_measurement_chart"]);
    expect(chartChecks(confirmCheck(check, 0, charts(good45)).check).body_measurement_chart).toBe("spot_checked");
  });
});
