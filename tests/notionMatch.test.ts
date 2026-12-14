import { describe, expect, it } from "vitest";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { readNotions } from "@/modules/projects/rules/advice";
import { readMatchRules, type PatternNeeds } from "@/modules/projects/rules/match";
import { matchNotion, matchNotions, type NotionItem } from "@/modules/projects/rules/notions";

// Matching stash notions to a pattern's notions (MATCH-3, MATCH-5, UNIT-4, UNIT-5; match rules in
// requirements Section 7B). Sample data only (OSS-3).

// The sewing match rule set, as in supabase/seed-projects.sql.
const rules = readMatchRules({
  weight_labels: ["light", "medium", "heavy"],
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

const m = (amount: number, unit: string | null, text = unit ? `${amount} ${unit}` : String(amount)) => ({ amount, unit, text });

let next = 0;
const item = (type: string, attributes: Record<string, unknown>, name = type): NotionItem => ({ id: `item-${++next}`, type, name, attributes });

const chart: Pick<PatternNeeds, "yardage" | "sizeOrder" | "selection" | "views"> = {
  yardage: [],
  sizeOrder: ["10", "12", "14"],
  selection: { all: [{ range: null, sizes: ["12"] }] },
  views: [],
};

const need = (note: string, view: string | null = null) => readNotions({ view, note })[0];
const check = (note: string, it: NotionItem, c = chart) => matchNotion(need(note), it, c, rules)!;
const reason = (r: { reasons: { topic: string; status: string; text: string }[] }, topic: string) => r.reasons.find((x) => x.topic === topic);

describe("Section 8 example", () => {
  it("pattern calls for 1 cm buttons, stash has 10 mm buttons: diameter matches, and the item still shows 10 mm", () => {
    const buttons = item("buttons", { diameter: m(10, "mm"), quantity: 8 });
    const r = check("six 1 cm buttons", buttons);
    expect(r.result).toBe("match");
    expect(reason(r, "diameter")).toEqual({ topic: "diameter", status: "met", text: "Diameter: 10 mm, as needed (1 cm)." });
    expect(buttons.attributes.diameter).toEqual(m(10, "mm"));
  });
});

describe("buttons", () => {
  it("a diameter more than 1 mm off is left out", () => {
    const r = check("six 5/8 in buttons", item("buttons", { diameter: m(20, "mm"), quantity: 6 }));
    expect(r.result).toBe("left_out");
    expect(reason(r, "diameter")!.text).toBe("Diameter is 20 mm, larger than the 5/8 in needed.");
  });

  it("too few buttons is a possible match, saying how many more", () => {
    const r = check("six 1 cm buttons", item("buttons", { diameter: m(10, "mm"), quantity: 4 }));
    expect(r.result).toBe("possible");
    expect(reason(r, "quantity")!.text).toBe("Quantity: 4. The pattern needs 6, 2 more.");
  });

  it("a blank diameter or quantity is a possible match", () => {
    expect(check("six 1 cm buttons", item("buttons", { quantity: 6 })).result).toBe("possible");
    expect(check("six 1 cm buttons", item("buttons", { diameter: m(10, "mm") })).result).toBe("possible");
  });

  it("a diameter with no unit is a possible match (UNIT-5)", () => {
    const r = check("six 1 cm buttons", item("buttons", { diameter: m(10, null), quantity: 6 }));
    expect(r.result).toBe("possible");
    expect(reason(r, "diameter")!.status).toBe("unsure");
  });
});

describe("zippers", () => {
  it("must be equal to or longer than the length needed", () => {
    expect(check("22 in zipper", item("zipper", { length: m(22, "in") })).result).toBe("match");
    expect(check("22 in zipper", item("zipper", { length: m(60, "cm") })).result).toBe("match");
    const short = check("22 in zipper", item("zipper", { length: m(9, "in") }));
    expect(short.result).toBe("left_out");
    expect(reason(short, "length")!.text).toBe("Length is 9 in, shorter than the 22 in needed.");
    expect(check("22 in zipper", item("zipper", {})).result).toBe("possible");
  });

  it("checks the type only when the pattern names one", () => {
    expect(check("9 in invisible zipper", item("zipper", { length: m(9, "in"), zipper_type: "invisible" })).result).toBe("match");
    expect(check("9 in invisible zipper", item("zipper", { length: m(9, "in"), zipper_type: "standard" })).result).toBe("left_out");
    expect(check("9 in invisible zipper", item("zipper", { length: m(9, "in") })).result).toBe("possible");
    expect(check("9 in zipper", item("zipper", { length: m(9, "in"), zipper_type: "standard" })).result).toBe("match");
    expect(check("24 in separating zipper", item("zipper", { length: m(24, "in"), zipper_type: "jacket" })).result).toBe("match");
  });
});

describe("interfacing", () => {
  const entry = (material: string, amount: number): YardageEntry => ({
    size: "12",
    view: "A",
    material,
    nap: null,
    fabric_width: { amount: 20, unit: "in", text: "20 in" },
    amount,
    unit: "yd",
    original_text: `${amount} yd`,
  });
  const withChart = { ...chart, yardage: [entry("Fabric", 3), entry("Fusible interfacing", 1)] };

  it("uses the yardage chart's interfacing rows when the notions line gives no amount", () => {
    const enough = check("fusible interfacing", item("interfacing", { application: "fusible", yardage: m(1, "yd"), width: m(20, "in") }), withChart);
    expect(enough.result).toBe("match");
    const short = check("fusible interfacing", item("interfacing", { application: "fusible", yardage: m(0.5, "yd"), width: m(20, "in") }), withChart);
    expect(short.result).toBe("possible");
    expect(reason(short, "amount")!.text).toContain("0.5 yd more");
  });

  it("uses an amount on the notions line", () => {
    expect(check("1 yd lightweight fusible interfacing", item("interfacing", { application: "fusible", weight: "light", yardage: m(1, "m") })).result).toBe("match");
  });

  it("fusible or sew-in, and weight, conflict when they differ", () => {
    const sewIn = check("1 yd fusible interfacing", item("interfacing", { application: "sew_in", yardage: m(2, "yd") }));
    expect(sewIn.result).toBe("left_out");
    expect(reason(sewIn, "application")!.text).toBe("This is sew-in. The pattern needs fusible.");
    expect(check("1 yd lightweight interfacing", item("interfacing", { weight: "heavy", yardage: m(2, "yd") })).result).toBe("left_out");
  });
});

describe("other notions", () => {
  it("elastic matches elastic, with sizes to check by eye", () => {
    const elastic = item("other_notion", { notion_type: "elastic", measurements: [m(1, "in")], quantity: m(2, "yd") });
    expect(check("elastic", elastic).result).toBe("match");
    const sized = check("1 yd of 1 in elastic", elastic);
    expect(sized.result).toBe("possible");
    expect(reason(sized, "size")!.text).toBe("This one is 1 in, 2 yd. The pattern needs 1 yd, 1 in. Check that it will do.");
    expect(matchNotion(need("elastic"), item("other_notion", { notion_type: "hook_and_eye" }), chart, rules)).toBeNull();
  });

  it("hooks and eyes check the count", () => {
    expect(check("two hooks and eyes", item("other_notion", { notion_type: "hook_and_eye", quantity: m(4, null) })).result).toBe("match");
    expect(check("two hooks and eyes", item("other_notion", { notion_type: "hook_and_eye", quantity: m(1, null) })).result).toBe("possible");
  });

  it("thread matches thread; color doesn't count", () => {
    expect(check("thread", item("thread", { color: ["red"] })).result).toBe("match");
  });

  it("wording the app can't place offers other notions that share a word with it, to check", () => {
    const pads = item("other_notion", { notion_type: "other" }, "Shoulder pads");
    const r = check("shoulder pads", pads);
    expect(r.result).toBe("possible");
    expect(r.reasons[0].text).toBe("The pattern needs “shoulder pads”. Check that this one will do.");
    expect(matchNotion(need("bias tape"), pads, chart, rules)).toBeNull();
  });
});

describe("matchNotions", () => {
  it("lists each need with the stash notions of its kind, matches first, for the chosen views", () => {
    const needs = [...readNotions({ view: null, note: "22 in zipper, six 1 cm buttons" }), ...readNotions({ view: "B", note: "elastic" })];
    const items = [
      item("zipper", { length: m(9, "in") }, "Short zipper"),
      item("zipper", { length: m(24, "in") }, "Long zipper"),
      item("buttons", { diameter: m(10, "mm"), quantity: 6 }),
      item("other_notion", { notion_type: "elastic" }),
    ];
    const results = matchNotions(needs, items, { ...chart, views: ["A"] }, rules);
    expect(results.map((r) => r.need.kind)).toEqual(["zipper", "buttons"]);
    expect(results[0].matches.map((x) => [x.item.name, x.result])).toEqual([
      ["Long zipper", "match"],
      ["Short zipper", "left_out"],
    ]);
    expect(results[1].matches).toHaveLength(1);
  });
});
