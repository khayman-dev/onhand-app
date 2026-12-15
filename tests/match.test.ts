import { describe, expect, it } from "vitest";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { readFabricAdvice, type AdviceLists } from "@/modules/projects/rules/advice";
import { fabricFrom, matchFabric, readMatchRules, type Fabric, type PatternNeeds } from "@/modules/projects/rules/match";

// Matching a stash fabric to a pattern (MATCH-1, MATCH-2, MATCH-5, UNIT-4, UNIT-5; match rules in
// requirements Section 7B). Sample data only (OSS-3).

const list = (...values: string[]) => values.map((v) => ({ value: v.toLowerCase().replace(/ /g, "_"), label: v }));
const lists: AdviceLists = {
  fiber: list("Cotton", "Linen", "Wool", "Rayon", "Polyester", "Spandex"),
  fabric_construction: list("Woven", "Knit"),
  fabric_type: list("Lawn", "Voile", "Poplin", "Jersey", "Denim", "Twill", "Crepe", "Gabardine"),
  fabric_weight: list("Light", "Medium", "Heavy"),
};

// The sewing match rule set, as in supabase/seed-projects.sql.
const rules = readMatchRules({
  weight_labels: ["light", "medium", "heavy"],
  tolerances: {
    fabric_amount: { rule: "at_least_required" },
    fabric_width: { rule: "within", amount: 2, unit: "in" },
    fabric_weight: { rule: "within_percent", percent: 10 },
    interfacing_amount: { rule: "at_least_required" },
    interfacing_width: { rule: "within", amount: 2, unit: "in" },
    button_diameter: { rule: "within", amount: 1, unit: "mm" },
    zipper_length: { rule: "at_least_required" },
  },
  construction_by_fabric_type: { woven: ["poplin", "lawn", "denim"], knit: ["jersey"] },
})!;

const m = (amount: number, unit: "yd" | "m" | "in" | "cm" | "oz" | "gsm", text = `${amount} ${unit}`) => ({ amount, unit, text });

function fabric(over: Partial<Fabric> = {}): Fabric {
  return {
    fabricTypes: ["poplin"],
    fibers: ["cotton"],
    constructions: ["woven"],
    stretchPercent: null,
    weight: null,
    yardage: m(4, "yd"),
    width: m(60, "in"),
    ...over,
  };
}

function entry(size: string, amount: number, unit: string | null, over: Partial<YardageEntry> = {}): YardageEntry {
  return {
    size,
    view: "A",
    material: "Fabric",
    nap: null,
    fabric_width: { amount: 60, unit: "in", text: "60 in" },
    amount,
    unit,
    original_text: unit ? `${amount} ${unit}` : String(amount),
    ...over,
  };
}

const sizes = ["6", "8", "10", "12", "14", "16", "18", "20", "22", "24", "26", "28", "30"];

function needs(over: Partial<PatternNeeds> & { note?: string } = {}): PatternNeeds {
  const { note = "Cotton poplin, lawn", ...rest } = over;
  return {
    advice: readFabricAdvice({ view: null, note }, lists),
    yardage: [entry("12", 2, "yd")],
    sizeOrder: sizes,
    selection: { all: [{ range: null, sizes: ["12"] }] },
    views: [],
    ...rest,
  };
}

const reason = (r: ReturnType<typeof matchFabric>, topic: string) => r.reasons.find((x) => x.topic === topic);

describe("Section 8 examples", () => {
  it("fabric has 2 m, pattern requires 2 yd: match, and the fabric still shows 2 m", () => {
    const r = matchFabric(fabric({ yardage: m(2, "m") }), needs(), rules, lists);
    expect(r.result).toBe("match");
    expect(reason(r, "amount")).toMatchObject({ status: "met" });
    expect(reason(r, "amount")!.text).toContain("2 m");
  });

  it("fabric has 2 yd, pattern requires 2 m: possible match, with the shortfall in the pattern's unit", () => {
    const r = matchFabric(fabric({ yardage: m(2, "yd") }), needs({ yardage: [entry("12", 2, "m")] }), rules, lists);
    expect(r.result).toBe("possible");
    expect(reason(r, "amount")).toMatchObject({ status: "short" });
    // 2 m - 2 yd (1.83 m) = 0.17 m.
    expect(reason(r, "amount")!.text).toContain("0.17 m more");
  });

  it("fabric 150 cm wide uses the 60 in yardage entry", () => {
    const chart = [entry("12", 3, "yd", { fabric_width: m(45, "in") }), entry("12", 2, "yd")];
    const r = matchFabric(fabric({ width: m(150, "cm"), yardage: m(2, "yd") }), needs({ yardage: chart }), rules, lists);
    expect(r.result).toBe("match");
    expect(reason(r, "width")!.text).toBe("Width: 150 cm, using the 60 in yardage.");
  });

  it("fabric 58 in wide uses the 60 in yardage entry", () => {
    const chart = [entry("12", 3, "yd", { fabric_width: m(45, "in") }), entry("12", 2, "yd")];
    const r = matchFabric(fabric({ width: m(58, "in"), yardage: m(2, "yd") }), needs({ yardage: chart }), rules, lists);
    expect(r.result).toBe("match");
    expect(reason(r, "width")!.text).toContain("60 in");
  });

  it("fabric has no width recorded: possible match, with width listed as missing", () => {
    const r = matchFabric(fabric({ width: null }), needs(), rules, lists);
    expect(r.result).toBe("possible");
    expect(reason(r, "width")).toMatchObject({ status: "blank" });
    expect(reason(r, "width")!.text).toContain("Width is blank");
  });

  it("pattern spans 6 to 30, sizes 12 and 14 selected: match uses the larger amount", () => {
    const chart = sizes.map((s, i) => entry(s, 2 + i * 0.25, "yd"));
    const selection = { all: [{ range: null, sizes: ["12", "14"] }] };
    // Size 12 needs 2.75 yd and 14 needs 3 yd.
    const enough = matchFabric(fabric({ yardage: m(3, "yd") }), needs({ yardage: chart, selection }), rules, lists);
    expect(enough.result).toBe("match");
    expect(reason(enough, "amount")!.text).toBe("Amount: 3 yd, enough for the 3 yd (size 12, 14) needed.");
    const short = matchFabric(fabric({ yardage: m(2.75, "yd") }), needs({ yardage: chart, selection }), rules, lists);
    expect(short.result).toBe("possible");
    expect(reason(short, "amount")!.text).toContain("0.25 yd more");
  });

  it("fabric weight 200 gsm, pattern recommends 6 oz: weight matches", () => {
    const r = matchFabric(fabric({ weight: m(200, "gsm") }), needs({ note: "6 oz cotton poplin" }), rules, lists);
    expect(r.result).toBe("match");
    expect(reason(r, "weight")).toMatchObject({ status: "met" });
  });

  it("fabric weight medium, pattern recommends 6 oz: possible match, with both values shown", () => {
    const r = matchFabric(fabric({ weight: { label: "medium" } }), needs({ note: "6 oz cotton poplin" }), rules, lists);
    expect(r.result).toBe("possible");
    expect(reason(r, "weight")!.text).toBe("Weight is medium. The pattern suggests 6 oz. Check that they're alike.");
  });
});

describe("fabric advice", () => {
  it("fits when it meets any one of the pattern's fabrics", () => {
    const r = matchFabric(fabric({ fabricTypes: ["lawn"] }), needs(), rules, lists);
    expect(r.result).toBe("match");
    expect(r.advice?.text).toBe("lawn");
  });

  it("leaves out a fabric whose values conflict", () => {
    const r = matchFabric(fabric({ fabricTypes: ["denim"] }), needs(), rules, lists);
    expect(r.result).toBe("left_out");
    expect(reason(r, "fabric_type")!.text).toBe("Fabric type is Denim. The pattern suggests Poplin.");
  });

  it("one shared value is enough for multi-value attributes", () => {
    const r = matchFabric(fabric({ fibers: ["cotton", "spandex"] }), needs(), rules, lists);
    expect(r.result).toBe("match");
  });

  it("a blank value with nothing that fits is not enough to tell, saying what's blank (product owner, 2026-12-15)", () => {
    const r = matchFabric(fabric({ fabricTypes: [] }), needs({ note: "Poplin" }), rules, lists);
    expect(r.result).toBe("unclear");
    expect(reason(r, "fabric_type")).toMatchObject({ status: "blank", text: "Fabric type is blank. The pattern suggests Poplin." });
  });

  it("stretch must be at least the recommended amount", () => {
    const note = "Knits with 25% stretch: jersey";
    const knit = { fabricTypes: ["jersey"], constructions: ["knit"] };
    expect(matchFabric(fabric({ ...knit, stretchPercent: 30 }), needs({ note }), rules, lists).result).toBe("match");
    expect(matchFabric(fabric({ ...knit, stretchPercent: 25 }), needs({ note }), rules, lists).result).toBe("match");
    expect(matchFabric(fabric({ ...knit, stretchPercent: 15 }), needs({ note }), rules, lists).result).toBe("left_out");
    const blank = matchFabric(fabric({ ...knit }), needs({ note }), rules, lists);
    expect(blank.result).toBe("possible");
    expect(reason(blank, "stretch")).toMatchObject({ status: "blank" });
  });

  it("weight labels compare only with each other, and measured weights within 10%", () => {
    expect(matchFabric(fabric({ weight: { label: "light" } }), needs({ note: "Lightweight lawn, poplin" }), rules, lists).result).toBe("match");
    expect(matchFabric(fabric({ weight: { label: "heavy" } }), needs({ note: "Lightweight lawn, poplin" }), rules, lists).result).toBe("left_out");
    expect(matchFabric(fabric({ weight: m(10, "oz") }), needs({ note: "6 oz poplin" }), rules, lists).result).toBe("left_out");
  });

  it("a blank value is a possible match when something else fits, such as the fiber", () => {
    const r = matchFabric(fabric({ fabricTypes: [], fibers: ["cotton"] }), needs({ note: "Cotton poplin" }), rules, lists);
    expect(r.result).toBe("possible");
    expect(reason(r, "fabric_type")).toMatchObject({ status: "blank" });
    expect(reason(r, "fiber")).toMatchObject({ status: "met" });
  });

  it("advice the app couldn't read is not enough to tell, and says so", () => {
    const r = matchFabric(fabric(), needs({ note: "Something drapey" }), rules, lists);
    expect(r.result).toBe("unclear");
    expect(reason(r, "advice")!.text).toContain("“Something drapey”");
  });

  it("a pattern with no fabric advice is not enough to tell", () => {
    const r = matchFabric(fabric(), { ...needs(), advice: [] }, rules, lists);
    expect(r.result).toBe("unclear");
    expect(r.advice).toBeNull();
  });

  it("uses only the advice for the chosen views", () => {
    const advice = [
      ...readFabricAdvice({ view: "A", note: "Denim" }, lists),
      ...readFabricAdvice({ view: "B", note: "Poplin" }, lists),
    ];
    expect(matchFabric(fabric(), { ...needs(), advice, views: ["A"] }, rules, lists).result).toBe("left_out");
    expect(matchFabric(fabric(), { ...needs(), advice, views: ["B"], yardage: [entry("12", 2, "yd", { view: "B" })] }, rules, lists).result).toBe("match");
  });

  it("color and print don't affect the result", () => {
    const withColor = fabricFrom({ fabric_type: "poplin", fiber: ["cotton"], construction: "woven", color: ["red"], print: "floral", yardage: m(4, "yd"), width: m(60, "in") });
    expect(matchFabric(withColor, needs(), rules, lists).result).toBe("match");
  });
});

describe("fabric amount", () => {
  it("no amount entered is a possible match", () => {
    const r = matchFabric(fabric({ yardage: null }), needs(), rules, lists);
    expect(r.result).toBe("possible");
    expect(reason(r, "amount")!.text).toBe("Amount is blank. The pattern needs 2 yd.");
  });

  it("no yardage entry for the fabric's width: amount unknown, possible match", () => {
    const r = matchFabric(fabric({ width: m(36, "in") }), needs(), rules, lists);
    expect(r.result).toBe("possible");
    expect(reason(r, "width")!.text).toBe("No yardage for a 36 in width, so the amount is unknown. The pattern lists 60 in.");
  });

  it("an amount with no unit is a possible match (UNIT-5)", () => {
    expect(matchFabric(fabric({ yardage: { amount: 3, unit: null, text: "3" } }), needs(), rules, lists).result).toBe("possible");
    expect(matchFabric(fabric(), needs({ yardage: [entry("12", 2, null)] }), rules, lists).result).toBe("possible");
  });

  it("no size selected: possible match when the fabric covers only part of the chart's range", () => {
    const chart = sizes.map((s, i) => entry(s, 2 + i * 0.25, "yd"));
    const covers = matchFabric(fabric({ yardage: m(5, "yd") }), needs({ yardage: chart, selection: null }), rules, lists);
    expect(covers.result).toBe("match");
    const part = matchFabric(fabric({ yardage: m(3, "yd") }), needs({ yardage: chart, selection: null }), rules, lists);
    expect(part.result).toBe("possible");
    expect(reason(part, "amount")!.text).toBe("Amount: 3 yd is enough for view A, sizes 6 to 14, not for view A, sizes 16 to 30.");
    const blank = matchFabric(fabric({ yardage: null }), needs({ yardage: chart, selection: null }), rules, lists);
    expect(reason(blank, "amount")!.text).toBe("Amount is blank. The pattern needs 2 yd to 5 yd.");
  });

  it("uses the main fabric, not lining or interfacing", () => {
    const chart = [entry("12", 2, "yd"), entry("12", 5, "yd", { material: "Lining" }), entry("12", 1, "yd", { material: "Fusible interfacing" })];
    expect(matchFabric(fabric({ yardage: m(2, "yd") }), needs({ yardage: chart }), rules, lists).result).toBe("match");
  });

  it("a chart with no widths uses its amounts whatever the fabric's width", () => {
    const r = matchFabric(fabric({ width: null }), needs({ yardage: [entry("12", 2, "yd", { fabric_width: null })] }), rules, lists);
    expect(r.result).toBe("match");
  });
});

describe("reading saved values", () => {
  it("reads a fabric's attributes and the match rule set", () => {
    expect(fabricFrom({ fabric_type: "lawn", weight: { label: "light", text: "Light" }, stretch_percent: 20 })).toMatchObject({
      fabricTypes: ["lawn"],
      weight: { label: "light" },
      stretchPercent: 20,
      yardage: null,
    });
    expect(readMatchRules({ tolerances: {} })).toBeNull();
    expect(rules.weightLabels).toEqual(["light", "medium", "heavy"]);
  });
});

describe("product owner's examples (2026-12-15)", () => {
  // A cotton poplin with no construction, stretch, or width entered.
  const poplin = fabric({ constructions: [], width: null, weight: { label: "light" } });

  it("poplin is a woven, so it doesn't fit a pattern for knits", () => {
    const r = matchFabric(poplin, needs({ note: "Lightweight knits" }), rules, lists);
    expect(r.result).toBe("left_out");
    expect(reason(r, "construction")!.text).toBe("Construction is Woven, since poplin is. The pattern suggests Knit.");
  });

  it("filler such as “For best results” isn't read as a suggestion", () => {
    const r = matchFabric(poplin, needs({ note: "For best results, use knits with 25% stretch" }), rules, lists);
    expect(r.result).toBe("left_out");
    expect(r.advice?.text).not.toBe("For best results");
  });

  it("lightweight poplin doesn't fit a pattern for tweed, a fabric the lists don't have", () => {
    const r = matchFabric(poplin, needs({ note: "Lightweight tweed" }), rules, lists);
    expect(r.result).toBe("left_out");
    expect(reason(r, "fabric_type")!.text).toBe("Fabric type is Poplin. The pattern suggests “Lightweight tweed”.");
  });

  it("a fabric with no type is not enough to tell for tweed, saying the type is blank", () => {
    const r = matchFabric(fabric({ fabricTypes: [] }), needs({ note: "Tweed" }), rules, lists);
    expect(r.result).toBe("unclear");
    expect(reason(r, "fabric_type")!.status).toBe("blank");
  });

  it("a construction that's entered comes before the one its type implies", () => {
    const r = matchFabric(fabric({ constructions: ["knit"] }), needs({ note: "Knits" }), rules, lists);
    expect(reason(r, "construction")!.status).toBe("met");
  });
});

describe("a word that's both a fiber and a fabric type", () => {
  const withLinen = { ...lists, fabric_type: [...lists.fabric_type, { value: "linen", label: "Linen" }] };
  const linen = () => ({ ...needs(), advice: readFabricAdvice({ view: null, note: "Linen" }, withLinen) });

  it("linen is met by a linen fiber or a linen fabric type", () => {
    const byFiber = matchFabric(fabric({ fibers: ["linen"], fabricTypes: [] }), linen(), rules, withLinen);
    expect(byFiber.result).toBe("match");
    const byType = matchFabric(fabric({ fibers: [], fabricTypes: ["linen"] }), linen(), rules, withLinen);
    expect(byType.result).toBe("match");
    expect(matchFabric(fabric({ fibers: ["cotton"] }), linen(), rules, withLinen).result).toBe("left_out");
  });
});
