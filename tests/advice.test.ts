import { describe, expect, it } from "vitest";
import { findMeasurements, findWords, readFabricAdvice, readNotions, type AdviceLists } from "@/modules/projects/rules/advice";

// Reading a pattern's fabric advice and notions from the sleeve's wording (MATCH-1, MATCH-3, decision 0021).
// Sample wording only (OSS-3).

const list = (...values: (string | [string, string, string[]?])[]) =>
  values.map((v) => (typeof v === "string" ? { value: v.toLowerCase().replace(/ /g, "_"), label: v } : { value: v[0], label: v[1], aliases: v[2] }));

const lists: AdviceLists = {
  fiber: list("Cotton", "Linen", "Wool", "Silk", "Rayon", "Polyester", ["spandex", "Spandex", ["Lycra", "elastane"]]),
  fabric_construction: list("Woven", "Knit"),
  fabric_type: list("Lawn", "Voile", "Poplin", "Jersey", "Gauze", "Double gauze", "Denim", "Twill", "Crepe", "Chiffon", "French terry", "Interlock", "Gabardine"),
  fabric_weight: list("Light", "Medium", "Heavy"),
};

describe("findWords", () => {
  it("finds labels, other names, and plurals, longest first", () => {
    expect(findWords("Double gauze, voiles", lists.fabric_type)).toEqual(["double_gauze", "voile"]);
    expect(findWords("Cotton with Lycra", lists.fiber)).toEqual(["cotton", "spandex"]);
    expect(findWords("Interlock knits", lists.fabric_construction)).toEqual(["knit"]);
  });

  it("doesn't find a word inside another", () => {
    expect(findWords("Silky fabrics", lists.fiber)).toEqual([]);
    expect(findWords("Linens", lists.fiber)).toEqual(["linen"]);
  });
});

describe("findMeasurements", () => {
  it("finds amounts with units as printed", () => {
    expect(findMeasurements('six 5/8" buttons (15 mm)').map((m) => [m.amount, m.unit, m.text])).toEqual([
      [0.625, "in", '5/8"'],
      [15, "mm", "15 mm"],
    ]);
    expect(findMeasurements("1 1/2 yd of 1/4 in elastic").map((m) => [m.amount, m.unit])).toEqual([
      [1.5, "yd"],
      [0.25, "in"],
    ]);
  });

  it("leaves out numbers with no unit", () => {
    expect(findMeasurements("six buttons, view 2")).toEqual([]);
  });
});

describe("readFabricAdvice", () => {
  const read = (note: string, view: string | null = null) => readFabricAdvice({ view, note }, lists);

  it("gives one fabric for each the note suggests", () => {
    const advice = read("Suggested fabrics: wool crepe, gabardine, linen", "A");
    expect(advice.map((a) => [a.text, a.fibers, a.fabricTypes, a.view])).toEqual([
      ["wool crepe", ["wool"], ["crepe"], "A"],
      ["gabardine", [], ["gabardine"], "A"],
      ["linen", ["linen"], [], "A"],
    ]);
  });

  it("reads stretch as the least needed", () => {
    const [advice] = read("Knits with at least 25% stretch");
    expect(advice).toMatchObject({ constructions: ["knit"], stretchPercent: 25 });
    expect(read("Stretch knits only, 50% stretch across the width")[0].stretchPercent).toBe(50);
  });

  it("reads a weight label or a measured weight", () => {
    expect(read("Lightweight cottons")[0]).toMatchObject({ fibers: ["cotton"], weight: { label: "light" } });
    expect(read("Mid-weight denim")[0].weight).toEqual({ label: "medium" });
    expect(read("Denim, 6 oz")[0].weight).toMatchObject({ amount: 6, unit: "oz" });
  });

  it("applies a weight or stretch said once to every fabric in the note", () => {
    const advice = read("Lightweight wovens: lawn, voile, poplin");
    expect(advice.map((a) => a.fabricTypes[0])).toEqual(["lawn", "voile", "poplin"]);
    expect(advice.every((a) => a.weight && "label" in a.weight && a.weight.label === "light")).toBe(true);
    expect(advice.every((a) => a.constructions.includes("woven"))).toBe(true);
  });

  it("doesn't read 'medium' as a weight unless it's about weight", () => {
    expect(read("Medium-weight twill")[0].weight).toEqual({ label: "medium" });
    expect(read("Twill in a medium print")[0].weight).toBeNull();
  });

  it("keeps wording it can't place, marked as not understood", () => {
    const advice = read("Boiled wool alternatives");
    expect(advice).toHaveLength(1);
    expect(advice[0]).toMatchObject({ fibers: ["wool"], understood: true });
    expect(read("Something drapey")[0]).toMatchObject({ text: "Something drapey", understood: false });
  });

  it("leaves out parts with nothing in them when others were read", () => {
    expect(read("Rayon challis and blends").map((a) => a.text)).toEqual(["Rayon challis"]);
  });

  it("reads nothing from a blank note", () => {
    expect(read("  ")).toEqual([]);
  });
});

describe("readNotions", () => {
  it("reads each notion with its count and size", () => {
    expect(readNotions({ view: "B", note: 'Notions: 22" zipper, six 5/8" (15 mm) buttons, thread' }).map((n) => [n.kind, n.quantity, n.measurements.map((m) => m.text), n.view])).toEqual([
      ["zipper", null, ['22"'], "B"],
      ["buttons", 6, ['5/8"', "15 mm"], "B"],
      ["thread", null, [], "B"],
    ]);
  });

  it("keeps hook and eye together, and reads counts in digits", () => {
    expect(readNotions({ view: null, note: "Hook and eye; 4 buttons 1/2 in" }).map((n) => [n.kind, n.quantity])).toEqual([
      ["hook_and_eye", null],
      ["buttons", 4],
    ]);
  });

  it("reads elastic's width and length", () => {
    const [elastic] = readNotions({ view: null, note: "1 yd of 1/4 in elastic" });
    expect(elastic.kind).toBe("elastic");
    expect(elastic.measurements.map((m) => m.text)).toEqual(["1 yd", "1/4 in"]);
  });

  it("calls anything else other", () => {
    expect(readNotions({ view: null, note: "Shoulder pads" })[0].kind).toBe("other");
  });
});

describe("wording the lists don't have (product owner, 2026-12-15)", () => {
  it("keeps a fabric the lists don't have, such as tweed, and drops filler", () => {
    expect(readFabricAdvice({ view: null, note: "Lawn, tweed" }, lists).map((a) => [a.text, a.unknownWords])).toEqual([
      ["Lawn", []],
      ["tweed", ["tweed"]],
    ]);
    expect(readFabricAdvice({ view: null, note: "For best results, use knits with 25% stretch" }, lists).map((a) => a.text)).toEqual([
      "use knits with 25% stretch",
    ]);
    expect(readFabricAdvice({ view: null, note: "Lightweight knits" }, lists)[0].unknownWords).toEqual([]);
  });
});

describe("linings (product owner, 2026-12-15)", () => {
  it("leaves out lining, underlining, and interlining suggestions, matching only the main fabric for now", () => {
    expect(readFabricAdvice({ view: "B", note: "Underlining: Chiffon" }, lists)).toEqual([]);
    expect(readFabricAdvice({ view: null, note: "Lining: Voile" }, lists)).toEqual([]);
    expect(readFabricAdvice({ view: null, note: "Interlining: Lawn" }, lists)).toEqual([]);
    const main = readFabricAdvice({ view: null, note: "Crepe, gabardine. Lining: Voile" }, lists);
    expect(main.map((a) => a.fabricTypes)).toEqual([["crepe"], ["gabardine"]]);
  });
});
