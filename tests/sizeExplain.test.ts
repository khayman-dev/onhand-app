import { describe, expect, it } from "vitest";
import { chartSlice, comparedText, fittingText, listText, noteText } from "@/modules/projects/sizes/explain";
import type { PersonMeasurement } from "@/modules/projects/rules/size";

const labels: Record<string, string> = { bust: "Full bust", hip: "Full hip", waist: "Waist" };
const label = (t: string) => labels[t] ?? t;
const person = (type: string, text: string): PersonMeasurement => ({
  measurementType: type,
  amount: parseFloat(text),
  unit: text.endsWith("cm") ? "cm" : "in",
  originalText: text,
});

describe("size reasons in words (SIZE-2)", () => {
  it("quotes the measurement as recorded and the chart as printed", () => {
    expect(
      comparedText({ measurementType: "bust", person: person("bust", "36 in"), size: "14", chartText: "36 in", smaller: null }, label),
    ).toBe("Full bust 36 in fits 14 (36 in).");
    expect(
      comparedText({ measurementType: "hip", person: person("hip", "112 cm"), size: "18", chartText: "44 in", smaller: null }, label),
    ).toBe("Full hip 112 cm fits 18 (44 in).");
  });

  it("says when a measurement falls between two sizes", () => {
    expect(
      comparedText(
        { measurementType: "hip", person: person("hip", "45 in"), size: "20", chartText: "46 in", smaller: { size: "18", chartText: "44 in" } },
        label,
      ),
    ).toBe("Full hip 45 in is between 18 (44 in) and 20 (46 in), so 20.");
  });

  it("states what's left out", () => {
    expect(noteText({ kind: "chart_missing", measurementType: "hip" }, label)).toBe("The chart doesn't give full hip, so it isn't compared.");
    expect(
      noteText(
        { kind: "larger_than_chart", measurementType: "hip", person: person("hip", "50 in"), largest: { size: "20", chartText: "46 in" } },
        label,
      ),
    ).toBe("Full hip 50 in is larger than the largest size, 20 (46 in). No size from it.");
    expect(noteText({ kind: "no_unit", measurementType: "bust" }, label)).toMatch(/^The chart's full bust has no unit/);
  });

  it("gives fitting notes with the size they fit", () => {
    expect(fittingText({ measurementType: "waist", person: person("waist", "30 in"), size: "16", chartText: "30 in" }, label)).toBe(
      "Waist 30 in fits 16 (30 in).",
    );
    expect(fittingText({ measurementType: "waist", person: person("waist", "40 in"), size: null, chartText: "34 in" }, label)).toBe(
      "Waist 40 in is larger than every size (largest 34 in).",
    );
  });

  it("lists things in words", () => {
    expect(listText(["12"])).toBe("12");
    expect(listText(["12", "14"])).toBe("12 and 14");
    expect(listText(["a", "b", "c"])).toBe("a, b, and c");
  });
});

describe("garment names on a wardrobe pattern", () => {
  it("says which garments a size is for", () => {
    const c = { measurementType: "bust", person: person("bust", "40 in"), size: "18", chartText: "40 in", smaller: null };
    expect(comparedText(c, label, ["Jacket", "Top"])).toBe("Full bust 40 in fits 18 (40 in), for the jacket and top.");
    expect(
      comparedText({ ...c, measurementType: "hip", person: person("hip", "44.5 in"), size: "22", chartText: "46 in", smaller: { size: "20", chartText: "44 in" } }, label, ["Pants"]),
    ).toBe("Full hip 44.5 in is between 20 (44 in) and 22 (46 in), so 22, for the pants.");
  });
});

describe("where the person is on the chart", () => {
  const entries = ["12", "14", "16", "18", "20", "22"].flatMap((size, i) => [
    { size, measurement_type: "bust", original_text: `${34 + 2 * i} in` },
    { size, measurement_type: "waist", original_text: `${27 + 2 * i} in` },
    { size, measurement_type: "hip", original_text: `${36 + 2 * i} in` },
  ]);
  const people = [person("bust", "40 in"), person("hip", "44.5 in"), person("waist", "35 in")];

  it("shows one size either side of the suggestion, with the person's values and the size each fits", () => {
    const range = {
      range: null,
      sizes: ["18", "22"],
      compared: [
        { measurementType: "bust", person: people[0], size: "18", chartText: "40 in", smaller: null },
        { measurementType: "hip", person: people[1], size: "22", chartText: "46 in", smaller: { size: "20", chartText: "44 in" } },
      ],
      notes: [],
      fitting: [{ measurementType: "waist", person: people[2], size: "22", chartText: "37 in" }],
    };
    expect(chartSlice(entries, range, ["bust", "hip"], ["waist"], people)).toEqual({
      sizes: ["16", "18", "20", "22"],
      rows: [
        { measurementType: "bust", person: "40 in", cells: ["38 in", "40 in", "42 in", "44 in"], fits: "18" },
        { measurementType: "hip", person: "44.5 in", cells: ["40 in", "42 in", "44 in", "46 in"], fits: "22" },
        { measurementType: "waist", person: "35 in", cells: ["31 in", "33 in", "35 in", "37 in"], fits: "22" },
      ],
    });
  });

  it("shows the largest sizes when a measurement is larger than every size", () => {
    const range = {
      range: null,
      sizes: [],
      compared: [],
      notes: [{ kind: "larger_than_chart" as const, measurementType: "hip", person: person("hip", "50 in"), largest: { size: "22", chartText: "46 in" } }],
      fitting: [],
    };
    expect(chartSlice(entries, range, ["hip"], [], [person("hip", "50 in")])?.sizes).toEqual(["18", "20", "22"]);
  });

  it("shows nothing when nothing was compared", () => {
    expect(chartSlice(entries, { range: null, sizes: [], compared: [], notes: [], fitting: [] }, ["bust"], [], [])).toBeNull();
  });
});
