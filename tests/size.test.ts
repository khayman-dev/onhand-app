import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { BodyMeasurementEntry } from "@/core/ai/readPatternSleeve";
import {
  readSizeRules,
  chooseMeasurements,
  suggestSizes,
  type PersonMeasurement,
  type SizeInput,
  type SizeSuggestion,
} from "@/modules/projects/rules/size";

// The sewing size rules, read from the seed so the tests use the real values.
const seed = readFileSync("supabase/seed-projects.sql", "utf8");
const sizeJson = JSON.parse(/\('size', '(\{[\s\S]*?\})'\)/.exec(seed)![1]);
const rules = readSizeRules(sizeJson)!;

const known = ["high_bust", "bust", "waist", "hip", "back_waist_length"];

function row(size: string, type: string, text: string, range?: string): BodyMeasurementEntry {
  const m = /^([\d.]+)(?:-([\d.]+))?\s*(in|cm)?$/.exec(text)!;
  const top = Number(m[2] ?? m[1]);
  return {
    size,
    measurement_type: type,
    ...(range ? { size_range: range } : {}),
    amount: top,
    amount_min: m[2] ? Number(m[1]) : null,
    unit: m[3] ?? null,
    original_text: text,
  };
}

function person(type: string, amount: number, unit: "in" | "cm" = "in"): PersonMeasurement {
  return { measurementType: type, amount, unit, originalText: `${amount} ${unit}` };
}

function suggest(over: Partial<SizeInput>): Extract<SizeSuggestion, { result: "suggested" }> {
  const s = suggestSizes({ chart: [], garmentTypes: [], person: [], knownTypes: known, rules, ...over });
  if (s.result !== "suggested") throw new Error("No suggestion");
  return s;
}

// A dress chart, sizes 12 to 20.
const dressChart = [
  ["12", "34 in", "26.5 in", "36 in"],
  ["14", "36 in", "28 in", "38 in"],
  ["16", "38 in", "30 in", "40 in"],
  ["18", "40 in", "32 in", "44 in"],
  ["20", "42 in", "34 in", "46 in"],
].flatMap(([size, bust, waist, hip]) => [row(size, "bust", bust), row(size, "waist", waist), row(size, "hip", hip)]);

describe("size rules from the seed", () => {
  it("reads the tolerance, garment types, and high bust rule", () => {
    expect(rules.tolerance).toEqual({ rule: "at_most", amount: 0.25, unit: "in" });
    expect(rules.byGarmentType.skirt).toEqual(["hip"]);
    expect(rules.fittingByGarmentType.skirt).toEqual(["waist"]);
    expect(rules.otherGarmentTypes).toEqual(["bust", "hip", "waist"]);
    expect(rules.alsoWhenListed).toEqual({ bust: ["high_bust"] });
    expect(rules.shownOrder).toEqual(["high_bust", "bust", "waist", "hip"]);
  });

  it("refuses rules with no tolerance or garment types", () => {
    expect(readSizeRules({})).toBeNull();
    expect(readSizeRules({ ...sizeJson, measurements_by_garment_type: undefined })).toBeNull();
  });

  it("the migration sets the same rules as the seed", () => {
    const sql = readFileSync("supabase/migrations-projects/20261214010000_size_rules_by_garment_type.sql", "utf8");
    expect(JSON.parse(/'(\{[\s\S]*\})'::jsonb/.exec(sql)![1])).toEqual(sizeJson);
  });
});

describe("Section 8 size examples", () => {
  it("hip 45 in between hip 44 (18) and 46 (20) suggests 20 and shows both", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["skirt"], person: [person("hip", 45), person("waist", 30)] });
    const [r] = s.ranges;
    expect(r.sizes).toEqual(["20"]);
    expect(r.compared).toMatchObject([{ measurementType: "hip", size: "20", chartText: "46 in", smaller: { size: "18", chartText: "44 in" } }]);
  });

  it("hip 112 cm fits a 44 in chart hip, within the 1/4 in tolerance, and stays 112 cm", () => {
    const hip = person("hip", 112, "cm");
    const s = suggest({ chart: dressChart, garmentTypes: ["skirt"], person: [hip] });
    const c = s.ranges[0].compared[0];
    expect(c).toMatchObject({ measurementType: "hip", size: "18", smaller: null });
    expect(c.person.originalText).toBe("112 cm");
    expect(hip.amount).toBe(112);
  });

  it("bust fits 12 and hip fits 14 on a dress: selects 12 and 14, with why", () => {
    const s = suggest({
      chart: dressChart,
      garmentTypes: ["dress"],
      person: [person("bust", 34), person("waist", 26), person("hip", 38)],
    });
    const [r] = s.ranges;
    expect(r.sizes).toEqual(["12", "14"]);
    expect(r.compared.map((c) => [c.measurementType, c.size])).toEqual([
      ["bust", "12"],
      ["hip", "14"],
    ]);
    expect(r.fitting.map((f) => [f.measurementType, f.size])).toEqual([["waist", "12"]]);
  });

  it("a skirt with waist and hip recorded but no bust doesn't report bust as missing", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["skirt"], person: [person("waist", 28), person("hip", 38)] });
    expect(s.measurements).toEqual(["hip"]);
    expect(s.personMissing).toEqual([]);
    expect(s.ranges[0].notes).toEqual([]);
    expect(s.ranges[0].sizes).toEqual(["14"]);
  });

  it("a pattern with no body measurement chart gets no suggestion", () => {
    expect(suggestSizes({ chart: [], garmentTypes: ["dress"], person: [person("bust", 34)], knownTypes: known, rules })).toEqual({
      result: "no_chart",
    });
  });
});

describe("picking by bust or hip, with waist as a fitting note", () => {
  it("a top is picked by bust; waist and hip are fitting notes that don't change it", () => {
    const s = suggest({
      chart: dressChart,
      garmentTypes: ["top"],
      person: [person("bust", 36), person("waist", 32), person("hip", 46)],
    });
    const [r] = s.ranges;
    expect(s.measurements).toEqual(["bust"]);
    expect(s.fittingMeasurements).toEqual(["waist", "hip"]);
    expect(r.sizes).toEqual(["14"]);
    expect(r.fitting).toEqual([
      { measurementType: "waist", person: person("waist", 32), size: "18", chartText: "32 in" },
      { measurementType: "hip", person: person("hip", 46), size: "20", chartText: "46 in" },
    ]);
  });

  it("coats and jackets are picked by bust, like tops", () => {
    for (const g of ["coat", "jacket"]) {
      expect(suggest({ chart: dressChart, garmentTypes: [g], person: [person("bust", 40)] }).measurements).toEqual(["bust"]);
    }
  });

  it("pants, skirts, and shorts are picked by hip, with waist a fitting note", () => {
    for (const g of ["pants", "skirt", "shorts"]) {
      const s = suggest({ chart: dressChart, garmentTypes: [g], person: [person("waist", 34), person("hip", 38)] });
      expect(s.ranges[0].sizes).toEqual(["14"]);
      expect(s.ranges[0].fitting).toMatchObject([{ measurementType: "waist", size: "20" }]);
    }
  });

  it("a fitting measurement larger than every size has no size", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["skirt"], person: [person("waist", 40), person("hip", 38)] });
    expect(s.ranges[0].fitting).toEqual([{ measurementType: "waist", person: person("waist", 40), size: null, chartText: "34 in" }]);
  });

  it("a fitting measurement missing from the person or chart is just left out", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["skirt"], person: [person("hip", 38)] });
    expect(s.personMissing).toEqual([]);
    expect(s.ranges[0].fitting).toEqual([]);
    expect(s.ranges[0].notes).toEqual([]);
  });
});

describe("size rules", () => {
  it("a measurement larger than every size is stated, with no suggestion from it", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["dress"], person: [person("bust", 36), person("hip", 50)] });
    const [r] = s.ranges;
    expect(r.sizes).toEqual(["14"]);
    expect(r.notes).toEqual([
      { kind: "larger_than_chart", measurementType: "hip", person: person("hip", 50), largest: { size: "20", chartText: "46 in" } },
    ]);
  });

  it("a blank measurement is stated and the rest still suggest a size", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["dress"], person: [person("hip", 40)] });
    expect(s.personMissing).toEqual(["bust"]);
    expect(s.ranges[0].sizes).toEqual(["16"]);
  });

  it("with no measurements recorded, nothing is suggested", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["dress"], person: [] });
    expect(s.ranges[0].sizes).toEqual([]);
    expect(s.personMissing).toEqual(["bust", "hip"]);
  });

  it("a measurement the chart doesn't give is stated", () => {
    const chart = dressChart.filter((e) => e.measurement_type !== "hip");
    const s = suggest({ chart, garmentTypes: ["dress"], person: [person("bust", 36), person("hip", 38)] });
    expect(s.ranges[0].notes).toEqual([{ kind: "chart_missing", measurementType: "hip" }]);
    expect(s.ranges[0].sizes).toEqual(["14"]);
  });

  it("an exact chart value fits that size, not between two", () => {
    const s = suggest({ chart: dressChart, garmentTypes: ["top"], person: [person("bust", 38)] });
    expect(s.ranges[0].compared[0]).toMatchObject({ size: "16", smaller: null });
  });

  it("up to 1/4 in over still fits; more goes to the next size", () => {
    expect(suggest({ chart: dressChart, garmentTypes: ["top"], person: [person("bust", 38.25)] }).ranges[0].sizes).toEqual(["16"]);
    expect(suggest({ chart: dressChart, garmentTypes: ["top"], person: [person("bust", 38.5)] }).ranges[0].sizes).toEqual(["18"]);
  });

  it("a range such as 84-88 cm fits anything up to its top", () => {
    const chart = [row("S", "bust", "84-88 cm"), row("M", "bust", "89-93 cm"), row("L", "bust", "94-98 cm")];
    const s = suggest({ chart, garmentTypes: ["top"], person: [person("bust", 86, "cm")] });
    expect(s.ranges[0].compared[0]).toMatchObject({ size: "S", chartText: "84-88 cm", smaller: null });
    const gap = suggest({ chart, garmentTypes: ["top"], person: [person("bust", 88.7, "cm")] });
    expect(gap.ranges[0].compared[0]).toMatchObject({ size: "M", smaller: { size: "S" } });
  });

  it("a chart amount with no unit isn't compared, and says so (UNIT-5)", () => {
    const chart = [row("10", "bust", "34"), row("12", "bust", "36")];
    const s = suggest({ chart, garmentTypes: ["top"], person: [person("bust", 35)] });
    expect(s.ranges[0].sizes).toEqual([]);
    expect(s.ranges[0].notes).toEqual([{ kind: "no_unit", measurementType: "bust" }]);
  });

  it("a chart with two size ranges suggests a size in each", () => {
    const chart = [
      row("12", "bust", "36 in", "00-16"),
      row("14", "bust", "38 in", "00-16"),
      row("16", "bust", "40 in", "00-16"),
      row("14", "bust", "37 in", "12-30"),
      row("16", "bust", "39 in", "12-30"),
    ];
    const s = suggest({ chart, garmentTypes: ["top"], person: [person("bust", 38.75)] });
    expect(s.ranges.map((r) => [r.range, r.sizes])).toEqual([
      ["00-16", ["16"]],
      ["12-30", ["16"]],
    ]);
  });

  it("names kept as printed, such as Seat, are listed and never used as hip", () => {
    const chart = [...dressChart.filter((e) => e.measurement_type !== "hip"), row("12", "Seat", "37 in")];
    const s = suggest({ chart, garmentTypes: ["skirt"], person: [person("hip", 36)] });
    expect(s.unknownNames).toEqual(["Seat"]);
    expect(s.ranges[0].notes).toEqual([{ kind: "chart_missing", measurementType: "hip" }]);
    expect(s.ranges[0].sizes).toEqual([]);
  });
});

describe("which measurements pick the size", () => {
  const listed = (types: string[]) => new Set(types);
  const all = listed(["high_bust", "bust", "waist", "hip", "back_waist_length"]);

  it("uses only bust when the chart only gives bust, not high bust", () => {
    expect(chooseMeasurements(["top"], rules, listed(["bust", "waist", "hip"]))).toMatchObject({ picking: ["bust"], fitting: ["waist", "hip"] });
  });

  it("adds high bust when the chart lists it with bust", () => {
    expect(chooseMeasurements(["dress"], rules, all)).toMatchObject({ picking: ["bust", "hip", "high_bust"], fitting: ["waist"] });
    // A skirt doesn't use bust, so high bust stays out.
    expect(chooseMeasurements(["skirt"], rules, all)).toMatchObject({ picking: ["hip"], fitting: ["waist"] });
  });

  it("a jumpsuit or your own type is picked by bust, or hip with no bust", () => {
    expect(chooseMeasurements(["jumpsuit"], rules, all)).toMatchObject({ picking: ["bust", "high_bust"], fitting: ["hip", "waist"] });
    expect(chooseMeasurements(["vest"], rules, listed(["bust", "waist"]))).toMatchObject({ picking: ["bust"], fitting: ["waist"] });
    expect(chooseMeasurements(["jumpsuit"], rules, listed(["waist", "hip"]))).toMatchObject({ picking: ["hip"], fitting: ["waist"] });
    expect(chooseMeasurements([], rules, listed(["waist", "hip"]))).toMatchObject({ picking: ["hip"], fitting: ["waist"] });
  });

  it("fitting measurements such as back waist length never pick a size", () => {
    expect(chooseMeasurements(["jumpsuit"], rules, listed(["back_waist_length"]))).toMatchObject({ picking: [], fitting: [] });
  });

  it("a top and skirt pattern is picked by bust and hip; waist is a fitting note", () => {
    expect(chooseMeasurements(["top", "skirt"], rules, listed(["bust", "waist", "hip"]))).toMatchObject({
      picking: ["bust", "hip"],
      fitting: ["waist"],
    });
  });

  it("says which garments each measurement picks the size for, on a wardrobe pattern", () => {
    expect(chooseMeasurements(["jacket", "top", "pants"], rules, all).pickedFor).toEqual({
      bust: ["jacket", "top"],
      hip: ["pants"],
      high_bust: ["jacket", "top"],
    });
    const s = suggest({ chart: dressChart, garmentTypes: ["jacket", "pants"], person: [person("bust", 40), person("hip", 45)] });
    expect(s.pickedFor).toEqual({ bust: ["jacket"], hip: ["pants"] });
    expect(s.ranges[0].sizes).toEqual(["18", "20"]);
  });

  it("shows high bust first, as on the measurement form", () => {
    const chart = [row("12", "high_bust", "33 in"), row("12", "bust", "35 in")];
    const s = suggest({ chart, garmentTypes: ["top"], person: [person("bust", 35), person("high_bust", 33)] });
    expect(s.measurements).toEqual(["high_bust", "bust"]);
    expect(s.ranges[0].compared.map((c) => c.measurementType)).toEqual(["high_bust", "bust"]);
  });
});
