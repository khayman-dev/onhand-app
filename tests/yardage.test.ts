import { describe, expect, it } from "vitest";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { viewLabels, yardageFor } from "@/modules/projects/rules/yardage";

function entry(size: string, text: string, over: Partial<YardageEntry> = {}): YardageEntry {
  const m = /^([\d.]+)\s*(yd|m)?$/.exec(text)!;
  return {
    size,
    view: "A",
    material: "Fabric",
    nap: null,
    fabric_width: { amount: 45, unit: "in", text: "45 in" },
    amount: Number(m[1]),
    unit: m[2] ?? null,
    original_text: text,
    ...over,
  };
}

const sizes = ["6", "8", "10", "12", "14", "16", "18", "20", "22", "24", "26", "28", "30"];
const chart = sizes.map((s, i) => entry(s, `${(2 + i * 0.125).toFixed(3)} yd`));
const one = (s: string[], range: string | null = null) => ({ all: [{ range, sizes: s }] });

describe("Section 8 example", () => {
  it("pattern spans 6 to 30, sizes 12 and 14 selected: uses those entries and the larger amount", () => {
    const r = yardageFor(chart, one(["12", "14"]), [], sizes);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].amounts).toEqual([
      { sizes: ["12"], text: "2.375 yd" },
      { sizes: ["14"], text: "2.500 yd" },
    ]);
    expect(r.rows[0].largest).toEqual({ sizes: ["14"], text: "2.500 yd" });
    expect(r.missingSizes).toEqual([]);
  });
});

describe("yardage for the selected sizes and views (SIZE-4)", () => {
  it("one size has its amount and no largest", () => {
    const r = yardageFor(chart, one(["18"]), [], sizes);
    expect(r.rows[0]).toMatchObject({ view: "A", material: "Fabric", width: "45 in", amounts: [{ sizes: ["18"], text: "2.750 yd" }], largest: null });
  });

  it("no size selected shows nothing", () => {
    expect(yardageFor(chart, one([]), [], sizes)).toEqual({ rows: [], missingSizes: [] });
  });

  it("keeps each width, material, and nap note as its own row, in chart order", () => {
    const c = [
      entry("12", "2 yd"),
      entry("12", "1.5 yd", { fabric_width: { amount: 60, unit: "in", text: "60 in" } }),
      entry("12", "0.5 yd", { material: "Lining" }),
      entry("12", "2.25 yd", { nap: "with nap" }),
    ];
    const r = yardageFor(c, one(["12"]), [], ["12"]);
    expect(r.rows.map((x) => [x.material, x.width, x.nap, x.amounts[0].text])).toEqual([
      ["Fabric", "45 in", null, "2 yd"],
      ["Fabric", "60 in", null, "1.5 yd"],
      ["Lining", "45 in", null, "0.5 yd"],
      ["Fabric", "45 in", "with nap", "2.25 yd"],
    ]);
  });

  it("shows only the chosen views, and entries for every view", () => {
    const c = [entry("12", "2 yd"), entry("12", "1 yd", { view: "B" }), entry("12", "0.25 yd", { view: null, material: "Interfacing" }), entry("12", "3 yd", { view: "C, D" })];
    expect(yardageFor(c, one(["12"]), ["B"], ["12"]).rows.map((r) => r.view)).toEqual(["B", null]);
    expect(yardageFor(c, one(["12"]), ["D"], ["12"]).rows.map((r) => r.view)).toEqual([null, "C, D"]);
    expect(yardageFor(c, one(["12"]), [], ["12"]).rows).toHaveLength(4);
  });

  it("a size group such as 6-22 covers each size in it, with one amount", () => {
    const c = [entry("6-22", "0.5 yd", { material: "Interfacing" }), entry("24-30", "0.75 yd", { material: "Interfacing" })];
    const r = yardageFor(c, one(["12", "14"]), [], sizes);
    expect(r.rows[0].amounts).toEqual([{ sizes: ["12", "14"], text: "0.5 yd" }]);
    expect(r.rows[0].largest).toBeNull();
    const across = yardageFor(c, one(["22", "24"]), [], sizes);
    expect(across.rows.map((x) => x.amounts)).toEqual([
      [
        { sizes: ["22"], text: "0.5 yd" },
        { sizes: ["24"], text: "0.75 yd" },
      ],
    ]);
    expect(across.rows[0].largest).toEqual({ sizes: ["24"], text: "0.75 yd" });
  });

  it("compares yd and m to find the largest, and shows each as printed", () => {
    const c = [entry("12", "2 yd"), entry("14", "1.9 m")];
    expect(yardageFor(c, one(["12", "14"]), [], ["12", "14"]).rows[0].largest).toEqual({ sizes: ["14"], text: "1.9 m" });
  });

  it("an amount with no unit can't be compared, so there's no largest (UNIT-5)", () => {
    const c = [entry("12", "2 yd"), entry("14", "2.25")];
    const r = yardageFor(c, one(["12", "14"]), [], ["12", "14"]);
    expect(r.rows[0].amounts).toHaveLength(2);
    expect(r.rows[0].largest).toBeNull();
  });

  it("lists selected sizes the chart has no amount for", () => {
    const r = yardageFor(chart.slice(0, 5), one(["12", "28"]), [], sizes);
    expect(r.missingSizes).toEqual(["28"]);
    expect(r.rows[0].amounts).toEqual([{ sizes: ["12"], text: "2.375 yd" }]);
  });

  it("with two size ranges, each range's entries use that range's sizes", () => {
    const c = [entry("16", "3 yd", { size_range: "00-16" }), entry("16", "3.25 yd", { size_range: "12-30" }), entry("18", "3.5 yd", { size_range: "12-30" })];
    const r = yardageFor(
      c,
      {
        all: [
          { range: "00-16", sizes: ["16"] },
          { range: "12-30", sizes: ["18"] },
        ],
      },
      [],
      ["16", "18"],
    );
    expect(r.rows.map((x) => [x.range, x.amounts])).toEqual([
      ["00-16", [{ sizes: ["16"], text: "3 yd" }]],
      ["12-30", [{ sizes: ["18"], text: "3.5 yd" }]],
    ]);
  });

  it("a chart in ranges with a selection in none uses every selected size", () => {
    const c = [entry("16", "3 yd", { size_range: "D cup" })];
    expect(yardageFor(c, one(["16"]), [], ["16"]).rows[0].amounts).toEqual([{ sizes: ["16"], text: "3 yd" }]);
  });
});

describe("each garment's views use its own sizes", () => {
  const c = [
    entry("18", "2.875 yd"),
    entry("22", "3.125 yd"),
    entry("18", "2.5 yd", { view: "C" }),
    entry("22", "2.75 yd", { view: "C" }),
    entry("18", "0.5 yd", { view: null, material: "Interfacing" }),
    entry("22", "0.625 yd", { view: null, material: "Interfacing" }),
    entry("18", "1 yd", { view: "A, C", material: "Lining" }),
    entry("22", "1.25 yd", { view: "A, C", material: "Lining" }),
  ];
  const selection = {
    all: [{ range: null, sizes: ["18", "22"] }],
    byView: { A: [{ range: null, sizes: ["18"] }], C: [{ range: null, sizes: ["22"] }] },
  };

  it("the jacket view uses 18 and the pants view 22, with no amount to compare", () => {
    const r = yardageFor(c, selection, [], ["18", "22"]);
    const of = (view: string | null, material = "Fabric") => r.rows.find((x) => x.view === view && x.material === material)!;
    expect(of("A").amounts).toEqual([{ sizes: ["18"], text: "2.875 yd" }]);
    expect(of("A").largest).toBeNull();
    expect(of("C").amounts).toEqual([{ sizes: ["22"], text: "2.75 yd" }]);
  });

  it("amounts for every view, or a view with no sizes of its own, use every selected size", () => {
    const r = yardageFor(c, selection, [], ["18", "22"]);
    expect(r.rows.find((x) => x.material === "Interfacing")!.largest).toEqual({ sizes: ["22"], text: "0.625 yd" });
    expect(r.rows.find((x) => x.material === "Lining")!.amounts.map((a) => a.sizes)).toEqual([["18"], ["22"]]);
  });
});

describe("view labels", () => {
  it("splits views printed together", () => {
    expect(viewLabels("A, B & C and D")).toEqual(["A", "B", "C", "D"]);
  });
});
