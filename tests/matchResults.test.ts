import { describe, expect, it } from "vitest";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { readFabricAdvice, readNotions, type AdviceLists } from "@/modules/projects/rules/advice";
import { readMatchRules } from "@/modules/projects/rules/match";
import { chartAttributes } from "@/core/capture/patternRead";
import { fabricResults, matchable, notionResults, patternResults, patternWording, type Candidate } from "@/modules/projects/match/results";

// Grouping stash fabric for a pattern as Match, Possible match, and left out (MATCH-1, MATCH-5 to MATCH-7).
// Sample data only (OSS-3).

const list = (...values: string[]) => values.map((v) => ({ value: v.toLowerCase(), label: v }));
const lists: AdviceLists = {
  fiber: list("Cotton", "Wool"),
  fabric_construction: list("Woven", "Knit"),
  fabric_type: list("Poplin", "Lawn", "Denim"),
  fabric_weight: list("Light", "Medium", "Heavy"),
};
const rules = readMatchRules({
  tolerances: {
    fabric_amount: { rule: "at_least_required" },
    interfacing_amount: { rule: "at_least_required" },
    fabric_width: { rule: "within", amount: 2, unit: "in" },
    interfacing_width: { rule: "within", amount: 2, unit: "in" },
    button_diameter: { rule: "within", amount: 1, unit: "mm" },
    fabric_weight: { rule: "within_percent", percent: 10 },
    zipper_length: { rule: "at_least_required" },
  },
})!;

const yardage: YardageEntry[] = [
  { size: "12", view: "A", material: "Fabric", nap: null, fabric_width: { amount: 60, unit: "in", text: "60 in" }, amount: 2, unit: "yd", original_text: "2 yd" },
];
const needs = { advice: readFabricAdvice({ view: null, note: "Poplin, lawn" }, lists), yardage, sizeOrder: ["12"], selection: null, views: [] };

const fabric = (title: string, status: string, attributes: Record<string, unknown>, type = "fabric"): Candidate => ({
  id: title,
  type,
  title,
  status,
  thumbnailUrl: null,
  attributes: { width: { amount: 60, unit: "in", text: "60 in" }, ...attributes },
});

describe("fabric results", () => {
  it("groups as Match and Possible match, keeps what's left out apart, and skips wishlist, used, and removed", () => {
    const candidates = [
      fabric("Enough poplin", "available", { fabric_type: "poplin", yardage: { amount: 3, unit: "yd", text: "3 yd" } }),
      fabric("Set-aside lawn", "allocated", { fabric_type: "lawn", yardage: { amount: 3, unit: "yd", text: "3 yd" } }),
      fabric("Short poplin", "available", { fabric_type: "poplin", yardage: { amount: 1, unit: "yd", text: "1 yd" } }),
      fabric("Denim", "available", { fabric_type: "denim", yardage: { amount: 3, unit: "yd", text: "3 yd" } }),
      fabric("Wished-for lawn", "wishlist", { fabric_type: "lawn" }),
      fabric("Used poplin", "used", { fabric_type: "poplin" }),
      fabric("Gone lawn", "removed", { fabric_type: "lawn" }),
      fabric("A zipper", "available", {}, "zipper"),
    ];
    const r = fabricResults(candidates, needs, rules, lists);
    expect(r.match.map((x) => x.item.title)).toEqual(["Enough poplin", "Set-aside lawn"]);
    expect(r.possible.map((x) => x.item.title)).toEqual(["Short poplin"]);
    expect(r.leftOut.map((x) => x.item.title)).toEqual(["Denim"]);
  });

  it("only available and allocated items can match (MATCH-6, MATCH-7)", () => {
    expect(["available", "allocated", "wishlist", "used", "removed"].filter(matchable)).toEqual(["available", "allocated"]);
  });
});

describe("notion results", () => {
  const notion = (title: string, type: string, status: string, attributes: Record<string, unknown>): Candidate => ({
    id: title,
    type,
    title,
    status,
    thumbnailUrl: null,
    attributes,
  });
  const chart = { yardage, sizeOrder: ["12"], selection: null, views: [] };

  it("lists each notion with the stash notions of its kind, grouped, and skips wishlist, used, and removed (MATCH-3)", () => {
    const needs = [...readNotions({ view: null, note: "22 in zipper, six 1 cm buttons" }), ...readNotions({ view: "B", note: "elastic" })];
    const candidates = [
      notion("Long zipper", "zipper", "available", { length: { amount: 24, unit: "in", text: "24 in" } }),
      notion("Set-aside zipper", "zipper", "allocated", { length: { amount: 22, unit: "in", text: "22 in" } }),
      notion("Short zipper", "zipper", "available", { length: { amount: 7, unit: "in", text: "7 in" } }),
      notion("Zipper with no length", "zipper", "available", {}),
      notion("Wished-for zipper", "zipper", "wishlist", { length: { amount: 22, unit: "in", text: "22 in" } }),
      notion("Used buttons", "buttons", "used", { diameter: { amount: 10, unit: "mm", text: "10 mm" }, quantity: 6 }),
      fabric("Poplin", "available", { fabric_type: "poplin" }),
    ];
    const r = notionResults(needs, candidates, { ...chart, views: ["A"] }, rules);
    expect(r.map((x) => x.need.text)).toEqual(["22 in zipper", "six 1 cm buttons"]);
    expect(r[0].results.match.map((x) => x.item.title)).toEqual(["Long zipper", "Set-aside zipper"]);
    expect(r[0].results.possible.map((x) => x.item.title)).toEqual(["Zipper with no length"]);
    expect(r[0].results.leftOut.map((x) => x.item.title)).toEqual(["Short zipper"]);
    expect(r[1].results).toEqual({ match: [], possible: [], unclear: [], leftOut: [] });
  });
});

describe("patterns for a fabric (MATCH-2)", () => {
  const chart = (amount: number) => ({
    fabric_recommendations: [{ view: "B", note: "Poplin, lawn" }],
    yardage_chart: {
      check: "spot_checked",
      entries: [8, 10, 12, 14].map((size, i) => ({
      size: String(size),
      view: "B",
      material: "Fabric",
      nap: null,
      fabric_width: { amount: 60, unit: "in", text: "60 in" },
      amount: amount + i * 0.5,
      unit: "yd",
      original_text: `${amount + i * 0.5} yd`,
      })),
    },
  });
  const pattern = (title: string, status: string, attributes: Record<string, unknown>): Candidate => ({
    id: title,
    type: "pattern",
    title,
    status,
    thumbnailUrl: null,
    attributes,
  });
  const lawn = { fabric_type: "lawn", width: { amount: 150, unit: "cm", text: "150 cm" }, yardage: { amount: 3, unit: "yd", text: "3 yd" } };

  it("groups the stash patterns by how the fabric fits, and keeps patterns with no suggestions apart", () => {
    const r = patternResults(
      lawn,
      [
        pattern("Blouse", "available", chart(1)),
        pattern("Dress", "available", chart(2)),
        pattern("Jeans", "allocated", { ...chart(1), fabric_recommendations: [{ view: null, note: "Denim" }] }),
        pattern("Mystery", "available", { yardage_chart: chart(1).yardage_chart }),
        pattern("Wished-for skirt", "wishlist", chart(1)),
      ],
      rules,
      lists,
    );
    expect(r.match.map((x) => x.item.title)).toEqual(["Blouse"]);
    expect(r.match[0].note).toBe("Suggested for view B: “lawn”");
    expect(r.possible.map((x) => x.item.title)).toEqual(["Dress"]);
    const amount = r.possible[0].match.reasons.find((x) => x.topic === "amount")!;
    expect(amount.text).toBe("Amount: 3 yd is enough for view B, sizes 8 to 12, not for view B, size 14.");
    expect(r.leftOut.map((x) => x.item.title)).toEqual(["Jeans"]);
    expect(r.noAdvice.map((x) => x.title)).toEqual(["Mystery"]);
  });
});

describe("a pattern not saved yet (MATCH-4)", () => {
  // The details as Add an item has them: charts read from the photos, not checked yet.
  const draft = chartAttributes(
    {
      views: [{ label: "A", name: "Top" }],
      yardage_chart: yardage,
      body_measurement_chart: [],
      finished_measurements: [],
      fabric_recommendations: [{ view: "A", note: "Poplin, lawn" }],
      notions_required: [{ view: "A", note: "22 in zipper" }],
    },
    "not_checked",
  );

  it("reads the fabric suggestions, notions, and yardage as for a saved pattern", () => {
    const w = patternWording(draft, lists);
    expect(w.advice.map((a) => a.text)).toEqual(["Poplin", "lawn"]);
    expect(w.notions.map((n) => [n.kind, n.text])).toEqual([["zipper", "22 in zipper"]]);
    expect(w.yardage).toEqual(yardage);
    expect(w.sizeOrder).toEqual(["12"]);
  });

  it("matches the stash fabric against it", () => {
    const w = patternWording(draft, lists);
    const r = fabricResults(
      [fabric("Blue poplin", "available", { fabric_type: "poplin", yardage: { amount: 3, unit: "yd", text: "3 yd" } })],
      { advice: w.advice, yardage: w.yardage, sizeOrder: w.sizeOrder, selection: null, views: [] },
      rules,
      lists,
    );
    expect(r.match.map((x) => x.item.title)).toEqual(["Blue poplin"]);
  });

  it("has nothing to match before the photos are read", () => {
    const w = patternWording({}, lists);
    expect(w.advice).toEqual([]);
    expect(w.notions).toEqual([]);
  });
});

describe("not enough details to tell (product owner, 2026-12-15)", () => {
  it("keeps patterns apart when the fabric has nothing that fits, only blanks", () => {
    const pattern = (title: string, note: string): Candidate => ({
      id: title,
      type: "pattern",
      title,
      status: "available",
      thumbnailUrl: null,
      attributes: { fabric_recommendations: [{ view: null, note }] },
    });
    const wool = { fiber: ["wool"], width: { amount: 60, unit: "in", text: "60 in" }, yardage: { amount: 2, unit: "yd", text: "2 yd" } };
    const r = patternResults(wool, [pattern("Blouse", "Lightweight voile"), pattern("Coat", "Wool gabardine"), pattern("Shirt", "Cotton poplin")], rules, {
      ...lists,
      fabric_type: list("Poplin", "Lawn", "Denim", "Voile", "Gabardine"),
    });
    expect(r.possible.map((x) => x.item.title)).toEqual(["Coat"]);
    expect(r.unclear.map((x) => x.item.title)).toEqual(["Blouse"]);
    expect(r.leftOut.map((x) => x.item.title)).toEqual(["Shirt"]);
  });
});
