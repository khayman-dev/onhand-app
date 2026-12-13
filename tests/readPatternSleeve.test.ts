import { describe, expect, it } from "vitest";
import type { AttributeDefinition, Lists } from "@/core/attributes/types";
import type { JsonRequest } from "@/core/ai/claude";
import { checkSleeve, readPatternSleeveWith, sizesIn, sleevePrompt, sleeveSchema } from "@/core/ai/readPatternSleeve";

// Sample data only (OSS-3).
const def = (d: Partial<AttributeDefinition> & Pick<AttributeDefinition, "key" | "label" | "dataType">): AttributeDefinition => ({
  isMultiValue: false,
  listKey: null,
  allowedUnits: null,
  config: {},
  ...d,
});
const definitions = [
  def({ key: "brand", label: "Brand", dataType: "text" }),
  def({ key: "pattern_number", label: "Pattern number", dataType: "text" }),
  def({ key: "garment_type", label: "Garment type", dataType: "list", listKey: "garment_type", isMultiValue: true }),
  def({ key: "sizes", label: "Sizes", dataType: "text", isMultiValue: true }),
  def({ key: "views", label: "Views", dataType: "structured", isMultiValue: true }),
  def({ key: "yardage_chart", label: "Yardage chart", dataType: "structured", isMultiValue: true }),
  def({ key: "body_measurement_chart", label: "Body measurement chart", dataType: "structured", isMultiValue: true, config: { measurement_type_list: "measurement_type" } }),
];
const lists: Lists = {
  garment_type: [{ id: "1", listKey: "garment_type", value: "dress", label: "Dress", isOwn: false }],
  measurement_type: [
    { id: "2", listKey: "measurement_type", value: "hip", label: "Hip", isOwn: false },
    { id: "3", listKey: "measurement_type", value: "high_bust", label: "High bust", isOwn: false },
  ],
};

const answer = {
  values: [
    { key: "brand", text: "Sample Patterns" },
    { key: "pattern_number", text: "1234" },
    { key: "garment_type", text: "dress" },
    { key: "sizes", text: "8, 10" },
  ],
  notes: "",
  views: [{ label: "A", name: "Midi dress" }],
  yardage_chart: [
    { material: "", size: "8", view: "A", fabric_width: '45"', nap: "with nap", amount: "2 3/8", unit: "yd" },
    { material: "Fabric", size: "10", view: "A", fabric_width: "115 cm", nap: "", amount: "2.2", unit: "m" },
    { material: "Fabric", size: "10", view: "A", fabric_width: '60"', nap: "", amount: "—", unit: "" },
    { material: "Fabric", size: "12", view: "A", fabric_width: '45"', nap: "", amount: "2 3/4?", unit: "yd" },
    { material: "Fusible interfacing", size: "8", view: "E", fabric_width: '20"*', nap: "", amount: "1/4", unit: "yd" },
    { material: "Fabric", size: "8", view: "E", fabric_width: "", nap: "", amount: "2 3/4", unit: "yd" },
    { material: "Fabric", size: "8", view: "E", fabric_width: "", nap: "", amount: "1 1/2", unit: "yd" },
  ],
  body_measurement_chart: [
    { size: "8", measurement: "Hip", amount: "33 1/2", unit: "in" },
    { size: "8", measurement: "High Bust", amount: "30", unit: "in" },
    { size: "8", measurement: "Back waist length", amount: "15 3/4", unit: "in" },
  ],
  fabric_recommendations: [{ view: "", note: "Cotton lawn, voile" }],
  notions_required: [{ view: "A", note: "22 in invisible zipper" }],
};

describe("checkSleeve (CAP-4, UNIT-1)", () => {
  const result = checkSleeve(answer, definitions, lists);

  it("checks the short details like typed values", () => {
    expect(result.values.map((v) => [v.key, v.value])).toEqual([
      ["brand", "Sample Patterns"],
      ["pattern_number", "1234"],
      ["garment_type", ["dress"]],
      ["sizes", ["8", "10"]],
    ]);
  });

  it("keeps each chart amount with its unit and the text printed", () => {
    expect(result.charts.yardage_chart[0]).toEqual({
      size: "8",
      view: "A",
      material: "Fabric",
      nap: "with nap",
      fabric_width: { amount: 45, unit: "in", text: '45"' },
      amount: 2.375,
      unit: "yd",
      original_text: "2 3/8 yd",
    });
    expect(result.charts.yardage_chart[1]).toMatchObject({ amount: 2.2, unit: "m", fabric_width: { amount: 115, unit: "cm" } });
  });

  it("keeps what each amount is for, apart from the view", () => {
    const interfacing = result.charts.yardage_chart.find((e) => e.material === "Fusible interfacing");
    expect(interfacing).toMatchObject({ view: "E", fabric_width: { amount: 20, unit: "in" }, amount: 0.25 });
  });

  it("skips empty cells, and lists entries to check", () => {
    expect(result.charts.yardage_chart).toHaveLength(5);
    expect(result.toCheck).toEqual([
      `Fabric, size 12, view A: "2 3/4? yd" couldn't be read as an amount.`,
      `Body measurement "Back waist length" isn't one the app knows. Check what this pattern means by it.`,
      "The body measurement chart has no measurements for size 10. Check the chart.",
      "Fabric, size 8, view E: 2 amounts but no fabric width.",
    ]);
  });

  it("matches only exact measurement names to the list, keeping others as printed", () => {
    expect(result.charts.body_measurement_chart.map((e) => e.measurement_type)).toEqual(["hip", "high_bust", "Back waist length"]);
    expect(result.charts.body_measurement_chart[0]).toMatchObject({ amount: 33.5, amount_min: null, unit: "in", original_text: "33 1/2 in" });
  });

  it("matches other names kept in the list's data, such as Hips, ignoring case", () => {
    const withAliases: Lists = {
      ...lists,
      measurement_type: [
        { id: "2", listKey: "measurement_type", value: "hip", label: "Hip", isOwn: false, aliases: ["Hips"] },
        { id: "4", listKey: "measurement_type", value: "bust", label: "Bust", isOwn: false, aliases: ["Full bust", "Full Bust/Chest"] },
      ],
    };
    const read = checkSleeve(
      {
        body_measurement_chart: [
          { size: "8", measurement: "HIPS", amount: "36", unit: "in" },
          { size: "8", measurement: "Full Bust/Chest", amount: "34", unit: "in" },
          { size: "8", measurement: "Back waist length", amount: "16", unit: "in" },
        ],
      },
      definitions,
      withAliases,
    );
    expect(read.charts.body_measurement_chart.map((e) => e.measurement_type)).toEqual(["hip", "bust", "Back waist length"]);
    expect(read.toCheck).toEqual([`Body measurement "Back waist length" isn't one the app knows. Check what this pattern means by it.`]);
  });

  it("never matches a similar name, such as Seat for hip", () => {
    const seat = checkSleeve(
      { body_measurement_chart: [{ size: "S", measurement: "Seat", amount: "95-99", unit: "cm" }] },
      definitions,
      lists,
    );
    expect(seat.charts.body_measurement_chart).toEqual([
      { size: "S", measurement_type: "Seat", amount: 99, amount_min: 95, unit: "cm", original_text: "95-99 cm" },
    ]);
    expect(seat.toCheck).toEqual([`Body measurement "Seat" isn't one the app knows. Check what this pattern means by it.`]);
  });

  it("reads finished garment measurements, including ranges, when the pattern has them", () => {
    const withFinished = [...definitions, def({ key: "finished_measurements", label: "Finished garment measurements", dataType: "structured", isMultiValue: true })];
    const read = checkSleeve(
      { finished_measurements: [{ size: "14", view: "A", measurement: "Bust", amount: "38", unit: "in" }, { size: "16", view: "", measurement: "Back length", amount: "45-46", unit: "in" }] },
      withFinished,
      lists,
    );
    expect(read.charts.finished_measurements).toEqual([
      { size: "14", view: "A", measurement: "Bust", amount: 38, amount_min: null, unit: "in", original_text: "38 in" },
      { size: "16", view: null, measurement: "Back length", amount: 46, amount_min: 45, unit: "in", original_text: "45-46 in" },
    ]);
    expect(checkSleeve({ finished_measurements: [{ size: "14", view: "A", measurement: "Bust", amount: "38", unit: "in" }] }, definitions, lists).charts.finished_measurements).toEqual([]);
  });

  it("keeps views, fabric recommendations, and notions", () => {
    expect(result.charts.views).toEqual([{ label: "A", name: "Midi dress" }]);
    expect(result.charts.fabric_recommendations).toEqual([]); // No such attribute in these sample definitions.
    expect(result.charts.notions_required).toEqual([]);
  });

  it("returns empty charts for a bad answer", () => {
    expect(checkSleeve(null, definitions, lists)).toMatchObject({ values: [], charts: { yardage_chart: [], body_measurement_chart: [] }, toCheck: [] });
  });
});

describe("readPatternSleeveWith", () => {
  it("sends the photos, front first, as a sleeve read with the chart schema", async () => {
    let sent: JsonRequest | undefined;
    const front = new Uint8Array([1]);
    const back = new Uint8Array([2]);
    await readPatternSleeveWith(async (r) => {
      sent = r;
      return answer;
    }, { photos: [front, back], definitions, lists });
    expect(sent?.kind).toBe("sleeve");
    expect(sent?.images).toEqual([front, back]);
    const props = (sent?.schema as { properties: Record<string, unknown> }).properties;
    expect(Object.keys(props)).toEqual([
      "values",
      "notes",
      "views",
      "yardage_chart",
      "body_measurement_chart",
      "finished_measurements",
      "fabric_recommendations",
      "notions_required",
    ]);
  });

  it("asks for every size and the amounts as printed, and lists only short details as keys", () => {
    const simple = definitions.filter((d) => d.dataType !== "structured");
    const prompt = sleevePrompt(simple, lists);
    expect(prompt).toContain("Read every row and every column, for every size");
    expect(prompt).toContain("sleeve (front and back), its instruction pages, or both");
    expect(prompt).toContain("Skip size conversion tables");
    expect(prompt).toContain("printed again as an example");
    expect(prompt).toContain("Never change it to a similar measurement");
    // Garment type takes several, as on Vogue-style sleeves with a jacket, top, dress, skirt, and pants.
    expect(prompt).toContain("- garment_type (Garment type): every one that applies, separated by commas, from dress (Dress)");
    expect(prompt).toContain("read the rows under every heading");
    const keys = (sleeveSchema(simple) as { properties: { values: { items: { properties: { key: { enum: string[] } } } } } }).properties.values.items.properties.key.enum;
    expect(keys).toEqual(["brand", "pattern_number", "garment_type", "sizes"]);
  });
});

describe("fabric widths", () => {
  it("reads alternative widths such as 44/45\" as the narrower width, not a fraction", async () => {
    const { parseFabricWidth } = await import("@/core/ai/readPatternSleeve");
    expect(parseFabricWidth('44/45"')).toEqual({ amount: 44, unit: "in", text: '44/45"' });
    expect(parseFabricWidth("58/60 in")).toEqual({ amount: 58, unit: "in", text: "58/60 in" });
    expect(parseFabricWidth('60"**')).toEqual({ amount: 60, unit: "in", text: '60"' });
    expect(parseFabricWidth("115cm")).toEqual({ amount: 115, unit: "cm", text: "115cm" });
    expect(parseFabricWidth("")).toBeNull();
  });

  it("flags a width that's probably misread", async () => {
    const { checkSleeve } = await import("@/core/ai/readPatternSleeve");
    const read = checkSleeve(
      { yardage_chart: [{ material: "Fabric", view: "A", fabric_width: '3/4"', nap: "", size: "8", amount: "3", unit: "yd" }] },
      definitions,
      lists,
    );
    expect(read.toCheck).toEqual(['Fabric width "3/4"" looks unlikely. Check the chart\'s widths.']);
  });
});

describe("amounts printed on one line for every size", () => {
  // Laid out like a real sleeve: views A and B in size columns, with view C
  // and the interfacing each printed once for every size. Sample data only (OSS-3).
  const read = checkSleeve(
    {
      views: [
        { label: "A", name: "Top" },
        { label: "B", name: "Skirt" },
        { label: "C", name: "Scarf" },
      ],
      yardage_chart: [
        { material: "Fabric", view: "A", fabric_width: '60"**', nap: "with nap", size: "8", amount: "7/8", unit: "yd" },
        { material: "Fabric", view: "A", fabric_width: '60"**', nap: "with nap", size: "10", amount: "1", unit: "yd" },
        { material: "Interfacing", view: "A", fabric_width: '20" to 25"', nap: "", size: "", amount: "3/8", unit: "yd" },
        { material: "Fabric", view: "B", fabric_width: '60"**', nap: "with nap", size: "8", amount: "1 5/8", unit: "yd" },
        { material: "Fabric", view: "C", fabric_width: '45" or 60"**', nap: "with nap", size: "", amount: "7/8", unit: "yd" },
      ],
    },
    definitions,
    lists,
  );

  it("gives the amount to every size in the chart", () => {
    const interfacing = read.charts.yardage_chart.filter((e) => e.material === "Interfacing");
    expect(interfacing.map((e) => e.size)).toEqual(["8", "10"]);
    expect(interfacing[0]).toMatchObject({ view: "A", amount: 0.375, unit: "yd", original_text: "3/8 yd" });
  });

  it("reads a range of widths as the narrower width, keeping the text", () => {
    const interfacing = read.charts.yardage_chart.find((e) => e.material === "Interfacing");
    expect(interfacing?.fabric_width).toEqual({ amount: 20, unit: "in", text: '20" to 25"' });
  });

  it("gives each width in \"45\" or 60\"\" its own entry with the same amount", () => {
    const scarf = read.charts.yardage_chart.filter((e) => e.view === "C");
    expect(scarf.map((e) => [e.size, e.fabric_width?.amount, e.amount, e.nap])).toEqual([
      ["8", 45, 0.875, "with nap"],
      ["8", 60, 0.875, "with nap"],
      ["10", 45, 0.875, "with nap"],
      ["10", 60, 0.875, "with nap"],
    ]);
    expect(read.toCheck).toEqual([]);
  });

  it("flags a view with no yardage", () => {
    const missed = checkSleeve(
      {
        views: [{ label: "A", name: "Top" }, { label: "B", name: "Top" }, { label: "E", name: "Scarf" }],
        yardage_chart: [{ material: "Fabric", view: "A, B", fabric_width: '60"', nap: "", size: "8", amount: "1", unit: "yd" }],
      },
      definitions,
      lists,
    );
    expect(missed.toCheck).toEqual(["View E has no yardage. Check the chart for its amounts."]);
  });

  it("uses the pattern's sizes when no row has one", () => {
    const only = checkSleeve(
      {
        values: [{ key: "sizes", text: "8, 10, 12" }],
        yardage_chart: [{ material: "Fabric", view: "", fabric_width: '45"', nap: "", size: "", amount: "1", unit: "yd" }],
      },
      definitions,
      lists,
    );
    expect(only.charts.yardage_chart.map((e) => e.size)).toEqual(["8", "10", "12"]);
  });

  it("asks the model to read single-line amounts", () => {
    const prompt = sleevePrompt([], lists);
    expect(prompt).toContain("Some amounts are printed on one line");
    expect(prompt).toContain("Give one entry per size, each with the same amount");
  });
});

describe("alternative widths", () => {
  it("splits widths printed with \"or\", sharing the last unit", async () => {
    const { alternativeWidths } = await import("@/core/ai/readPatternSleeve");
    expect(alternativeWidths('45" or 60"**')).toEqual(['45"', '60"**']);
    expect(alternativeWidths('45 or 60"')).toEqual(['45"', '60"']);
    expect(alternativeWidths("115 or 150 cm")).toEqual(["115 cm", "150 cm"]);
    expect(alternativeWidths('44/45"')).toEqual(['44/45"']);
    expect(alternativeWidths("")).toEqual([]);
  });

  it("reads a width range with or without a unit on both ends", async () => {
    const { parseFabricWidth } = await import("@/core/ai/readPatternSleeve");
    expect(parseFabricWidth('20 to 25"')).toEqual({ amount: 20, unit: "in", text: '20 to 25"' });
    expect(parseFabricWidth("90 to 112 cm")).toEqual({ amount: 90, unit: "cm", text: "90 to 112 cm" });
  });
});

// A made-up chart laid out like some websites print theirs: a heading that
// says "(in CM)" over amounts in meters, with decimal commas.
describe("decimal commas and a heading's unit", () => {
  const read = (unit: string) =>
    checkSleeve(
      {
        yardage_chart: [
          { material: "Fabric", size: "36", view: "", fabric_width: "140 cm", nap: "", amount: "0,85", unit },
          { material: "Fabric", size: "38", view: "", fabric_width: "140 cm", nap: "", amount: "1,25", unit },
        ],
      },
      definitions,
      lists,
    );

  it("reads a decimal comma as a decimal point, keeping the text as printed", () => {
    expect(read("m").charts.yardage_chart[0]).toMatchObject({ amount: 0.85, unit: "m", original_text: "0,85 m", fabric_width: { amount: 140, unit: "cm" } });
    expect(read("m").toCheck).toEqual([]);
  });

  it("flags fabric amounts in cm too small to be centimeters, once per material", () => {
    expect(read("cm").toCheck).toEqual([`Fabric: "0,85 cm" is very little fabric. The chart's amounts may be in meters; check the unit.`]);
  });
});

describe("sizes missing from one chart", () => {
  const yardage = (size: string) => ({ material: "Fabric", size, view: "", fabric_width: "140 cm", nap: "", amount: "1,25", unit: "m" });
  const body = (size: string) => ({ size, measurement: "Hip", amount: "34", unit: "in" });

  it("flags sizes the body chart has but the yardage chart doesn't, such as a missed first column", () => {
    const read = checkSleeve({ yardage_chart: ["38", "40"].map(yardage), body_measurement_chart: ["36", "38", "40"].map(body) }, definitions, lists);
    expect(read.toCheck).toEqual(["The yardage chart has no amounts for size 36. Check the chart."]);
  });

  it("flags sizes the yardage chart has but the body chart doesn't", () => {
    const read = checkSleeve({ yardage_chart: ["36", "38", "40"].map(yardage), body_measurement_chart: ["38"].map(body) }, definitions, lists);
    expect(read.toCheck).toEqual(["The body measurement chart has no measurements for sizes 36, 40. Check the chart."]);
  });

  it("says nothing when the charts cover the same sizes, or one is missing", () => {
    expect(checkSleeve({ yardage_chart: ["36", "38"].map(yardage), body_measurement_chart: ["38", "36"].map(body) }, definitions, lists).toCheck).toEqual([]);
    expect(checkSleeve({ yardage_chart: ["36"].map(yardage) }, definitions, lists).toCheck).toEqual([]);
  });
});

// A made-up chart that prints one amount per size group, as some websites do.
describe("size groups in a yardage chart", () => {
  const body = ["00", "0", "2", "4", "6", "8"].map((size) => ({ size, measurement: "Hip", amount: "34", unit: "in" }));
  const read = checkSleeve(
    {
      yardage_chart: [
        { material: "Fabric", size: "00-4", view: "A", fabric_width: '44"', nap: "", amount: "1 3/4", unit: "yd" },
        { material: "Fabric", size: "6 – 8", view: "A", fabric_width: '44"', nap: "", amount: "2", unit: "yd" },
      ],
      body_measurement_chart: body,
    },
    definitions,
    lists,
  );

  it("gives each size in a group its own entry, with the amount as printed", () => {
    expect(read.charts.yardage_chart.map((e) => [e.size, e.amount, e.original_text])).toEqual([
      ["00", 1.75, "1 3/4 yd"],
      ["0", 1.75, "1 3/4 yd"],
      ["2", 1.75, "1 3/4 yd"],
      ["4", 1.75, "1 3/4 yd"],
      ["6", 2, "2 yd"],
      ["8", 2, "2 yd"],
    ]);
    expect(read.toCheck).toEqual([]);
  });

  it("keeps a size as printed when its ends aren't sizes the pattern lists", () => {
    expect(sizesIn("B-cup", ["00", "0", "2"])).toEqual(["B-cup"]);
    expect(sizesIn("2-00", ["00", "0", "2"])).toEqual(["2-00"]);
    expect(sizesIn("12", ["10", "12"])).toEqual(["12"]);
  });
});
