import { describe, expect, it } from "vitest";
import { parseChartAmount } from "@/core/units/parse";

describe("parseChartAmount (UNIT-1)", () => {
  it("reads a single amount", () => {
    expect(parseChartAmount("36 in")).toEqual({ amount: 36, amount_min: null, unit: "in", text: "36 in" });
    expect(parseChartAmount("2 5/8 Yd")).toEqual({ amount: 2.625, amount_min: null, unit: "yd", text: "2 5/8 Yd" });
    expect(parseChartAmount("2-1/2 yd")).toEqual({ amount: 2.5, amount_min: null, unit: "yd", text: "2-1/2 yd" });
  });

  it("reads a range, keeping both ends and the text printed", () => {
    expect(parseChartAmount("84-88 cm")).toEqual({ amount: 88, amount_min: 84, unit: "cm", text: "84-88 cm" });
    expect(parseChartAmount("101 – 105 cm")).toEqual({ amount: 105, amount_min: 101, unit: "cm", text: "101 – 105 cm" });
    expect(parseChartAmount("32 1/2-34 in")).toEqual({ amount: 34, amount_min: 32.5, unit: "in", text: "32 1/2-34 in" });
  });

  it("reads a range with a fraction at the top end", () => {
    expect(parseChartAmount("29 1/2-30 1/2 in")).toEqual({ amount: 30.5, amount_min: 29.5, unit: "in", text: "29 1/2-30 1/2 in" });
    expect(parseChartAmount("39-41 1/2 in")).toEqual({ amount: 41.5, amount_min: 39, unit: "in", text: "39-41 1/2 in" });
    expect(parseChartAmount("29½-30½ in")).toEqual({ amount: 30.5, amount_min: 29.5, unit: "in", text: "29½-30½ in" });
    expect(parseChartAmount("26½-28")).toEqual({ amount: 28, amount_min: 26.5, unit: null, text: "26½-28" });
  });

  it("refuses text that isn't an amount or range", () => {
    expect(parseChartAmount("about a yard")).toBeNull();
    expect(parseChartAmount("88-84 cm")).toBeNull();
    expect(parseChartAmount("")).toBeNull();
  });
});
