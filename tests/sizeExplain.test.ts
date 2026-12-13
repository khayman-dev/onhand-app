import { describe, expect, it } from "vitest";
import { comparedText, fittingText, listText, noteText } from "@/modules/projects/sizes/explain";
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
