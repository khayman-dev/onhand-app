import { describe, expect, it } from "vitest";
import type { BodyMeasurementEntry, SleeveCharts, YardageEntry } from "@/core/ai/readPatternSleeve";
import type { AttributeDefinition } from "@/core/attributes/types";
import type { PatternRead } from "@/core/capture/readPattern";
import { chosenValue, combineReread, rereadSummary } from "@/core/capture/rereadPattern";

// Reading a saved pattern's photos again after a photo is added (CAP-12,
// decision 0023). What's saved comes first. Sample data only (OSS-3).

const def = (key: string, label: string): AttributeDefinition => ({
  key,
  label,
  dataType: "text",
  isMultiValue: false,
  listKey: null,
  allowedUnits: null,
  config: {},
});
const definitions = [def("brand", "Brand"), def("pattern_name", "Pattern name"), def("pattern_number", "Pattern number"), def("sizes", "Sizes")];

const noCharts: SleeveCharts = {
  views: [],
  yardage_chart: [],
  body_measurement_chart: [],
  finished_measurements: [],
  fabric_recommendations: [],
  notions_required: [],
};
const yardage = (size: string, amount: number): YardageEntry => ({
  size,
  view: "A",
  material: "Fabric",
  nap: null,
  fabric_width: null,
  amount,
  unit: "yd",
  original_text: `${amount} yd`,
});
const bust = (size: string, amount: number): BodyMeasurementEntry =>
  ({ size, measurement_type: "bust", amount, amount_min: null, unit: "in", original_text: `${amount}` }) as BodyMeasurementEntry;

const read = (values: Record<string, string>, charts: Partial<SleeveCharts> = {}, notes = ""): PatternRead => ({
  proposal: {
    values: Object.entries(values).map(([key, text]) => ({ key, label: key, value: text, text })),
    notes,
    charts: { ...noCharts, ...charts },
    toCheck: [],
  },
  definitions,
  lists: {},
  seconds: 30,
});

const savedForm = { brand: "Sample Patterns", pattern_name: "", pattern_number: "1234", sizes: "" };
const savedAttributes = {
  brand: "Sample Patterns",
  pattern_number: "1234",
  yardage_chart: { check: "spot_checked", entries: [yardage("8", 2)] },
  views: [{ label: "A", name: "Dress" }],
};

describe("combineReread", () => {
  it("keeps saved details, fills in blank ones, and lists the ones that read differently", () => {
    const result = combineReread(
      read({ brand: "sample patterns", pattern_name: "Hansie", pattern_number: "1235", sizes: "6-22" }),
      savedForm,
      definitions,
      {},
      savedAttributes,
      "",
    );
    expect(result.values).toEqual({ brand: "Sample Patterns", pattern_name: "Hansie", pattern_number: "1234", sizes: "6-22" });
    expect(result.filled).toEqual(["pattern_name", "sizes"]);
    // Case alone isn't a difference.
    expect(result.conflicts.map((c) => [c.key, c.saved, c.read])).toEqual([["pattern_number", "1234", "1235"]]);
  });

  it("adds only the charts and lists the pattern doesn't have, marked not checked yet", () => {
    const result = combineReread(
      read(
        {},
        {
          yardage_chart: [yardage("8", 3)],
          body_measurement_chart: [bust("8", 33)],
          views: [{ label: "A", name: "Top" }],
          notions_required: [{ view: null, note: "Zip" }],
        },
      ),
      savedForm,
      definitions,
      {},
      savedAttributes,
      "",
    );
    expect(result.added).toEqual({
      body_measurement_chart: { check: "not_checked", entries: [bust("8", 33)] },
      notions_required: [{ view: null, note: "Zip" }],
    });
    expect(result.addedCharts).toEqual(["body_measurement_chart"]);
  });

  it("fills in notes only when the pattern has none", () => {
    const withNotes = read({}, {}, "Drafted for 5 ft 6 in.");
    expect(combineReread(withNotes, savedForm, definitions, {}, savedAttributes, "").notes).toBe("Drafted for 5 ft 6 in.");
    expect(combineReread(withNotes, savedForm, definitions, {}, savedAttributes, "Bought at a fair").notes).toBeNull();
  });

  it("leaves out details the edit form doesn't show", () => {
    const result = combineReread(read({ pattern_link: "https://patterns.example.com" }), savedForm, definitions, {}, savedAttributes, "");
    expect(result.filled).toEqual([]);
    expect(result.values).toEqual(savedForm);
  });

  it("gives back the saved or the read value for the user's choice", () => {
    const [conflict] = combineReread(read({ pattern_number: "1235" }), savedForm, definitions, {}, savedAttributes, "").conflicts;
    expect(chosenValue(conflict, "saved")).toBe("1234");
    expect(chosenValue(conflict, "read")).toBe("1235");
  });
});

describe("rereadSummary", () => {
  it("says what the read filled in, will add, and gives differently", () => {
    const result = combineReread(
      read({ pattern_name: "Hansie", pattern_number: "1235" }, { body_measurement_chart: [bust("8", 33)] }),
      savedForm,
      definitions,
      {},
      savedAttributes,
      "",
    );
    expect(rereadSummary(result, definitions)).toBe(
      "Filled in Pattern name. Will add the body measurement chart when you save, to spot-check on the pattern's page. One detail reads differently from what's saved: choose below.",
    );
  });

  it("says when the read found nothing new", () => {
    const result = combineReread(read({ brand: "Sample Patterns" }), savedForm, definitions, {}, savedAttributes, "");
    expect(rereadSummary(result, definitions)).toBe("The pattern already has everything the new read found.");
  });
});
