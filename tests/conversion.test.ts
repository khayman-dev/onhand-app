import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseMeasurement, type Measurement } from "@/core/units/parse";
import { convert, unitKind } from "@/modules/projects/rules/convert";
import {
  compare,
  outcome,
  readSizeTolerance,
  readTolerance,
  type Tolerance,
} from "@/modules/projects/rules/compare";

// The sewing rule sets, read from the seed so the tests use the real values.
const seed = readFileSync("supabase/seed-projects.sql", "utf8");
const ruleSet = (key: string): Record<string, unknown> => {
  const m = new RegExp(`\\('${key}', '(\\{[\\s\\S]*?\\})'\\)`).exec(seed);
  if (!m) throw new Error(`No "${key}" rule set in seed-projects.sql`);
  return JSON.parse(m[1]);
};
const matchTolerances = ruleSet("match").tolerances as Record<string, unknown>;
const tolerance = (name: string): Tolerance => {
  const t = readTolerance(matchTolerances[name]);
  if (!t) throw new Error(`Unreadable tolerance "${name}"`);
  return t;
};
const sizeTolerance = (): Tolerance => {
  const t = readSizeTolerance(ruleSet("size"));
  if (!t) throw new Error("Unreadable size tolerance");
  return t;
};

const m = (input: string): Measurement => {
  const result = parseMeasurement(input);
  if (!result.ok || !result.value) throw new Error(`Expected "${input}" to parse`);
  return result.value;
};

describe("convert (UNIT-4)", () => {
  it.each([
    [1, "yd", "in", 36],
    [1, "yd", "m", 0.9144],
    [1, "in", "cm", 2.54],
    [1, "cm", "mm", 10],
    [1, "m", "cm", 100],
    [44, "in", "cm", 111.76],
    [6, "oz", "gsm", 203.4],
    [200, "gsm", "oz", 5.899],
  ] as const)("%s %s is %s %s", (amount, from, to, expected) => {
    expect(convert(amount, from, to)).toBeCloseTo(expected, 1);
  });

  it("leaves the amount alone for the same unit", () => {
    expect(convert(2.5, "yd", "yd")).toBe(2.5);
  });

  it("won't convert between a length and a fabric weight", () => {
    expect(convert(2, "yd", "gsm")).toBeNull();
    expect(convert(6, "oz", "in")).toBeNull();
    expect(unitKind("oz")).toBe("weight");
    expect(unitKind("mm")).toBe("length");
  });
});

describe("the sewing rule set's tolerances can be read", () => {
  it.each(Object.keys(matchTolerances))("%s", (name) => {
    expect(readTolerance(matchTolerances[name])).not.toBeNull();
  });

  it("size: up to 1/4 in over the chart value", () => {
    expect(sizeTolerance()).toEqual({ rule: "at_most", amount: 0.25, unit: "in" });
  });

  it.each([
    null,
    "within",
    { rule: "close_enough" },
    { rule: "within", amount: 2 },
    { rule: "within", amount: 2, unit: "furlong" },
    { rule: "within", amount: -1, unit: "in" },
    { rule: "within_percent" },
  ])("rejects %j", (json) => {
    expect(readTolerance(json)).toBeNull();
  });
});

describe("requirements Section 8, Projects and Matching add-on", () => {
  it("Fabric has 2 m. Pattern requires 2 yd: match, and the fabric still shows 2 m", () => {
    const fabric = m("2 m");
    const before = structuredClone(fabric);
    const c = compare(fabric, m("2 yd"), tolerance("fabric_amount"));
    expect(outcome(c)).toBe("yes");
    expect(fabric).toEqual(before);
    expect(fabric.text).toBe("2 m");
  });

  it("Fabric has 2 yd. Pattern requires 2 m: short, with the shortfall in the pattern's unit", () => {
    const c = compare(m("2 yd"), m("2 m"), tolerance("fabric_amount"));
    expect(c.result).toBe("short");
    if (c.result !== "short") return;
    expect(c.by.unit).toBe("m");
    expect(c.by.amount).toBeCloseTo(0.1712, 3);
  });

  it("Fabric is 150 cm wide. Pattern lists yardage for 60 in width: the 60 in entry fits", () => {
    expect(outcome(compare(m("150 cm"), m("60 in"), tolerance("fabric_width")))).toBe("yes");
  });

  it("Fabric is 58 in wide. Pattern lists yardage for 60 in width: the 60 in entry fits", () => {
    expect(outcome(compare(m("58 in"), m("60 in"), tolerance("fabric_width")))).toBe("yes");
  });

  it("Pattern calls for 1 cm buttons. Stash has 10 mm buttons: matches, still shown as 10 mm", () => {
    const buttons = m("10 mm");
    expect(outcome(compare(buttons, m("1 cm"), tolerance("button_diameter")))).toBe("yes");
    expect(buttons).toEqual({ amount: 10, unit: "mm", text: "10 mm" });
  });

  it("Fabric has no width recorded: can't be settled, with width listed as missing", () => {
    const c = compare(null, m("60 in"), tolerance("fabric_width"));
    expect(c).toEqual({ result: "missing", missing: ["have"] });
    expect(outcome(c)).toBe("unsure");
  });

  it("Fabric weight is 200 gsm. Pattern recommends 6 oz fabric: weight matches", () => {
    const fabric = m("200 gsm");
    expect(outcome(compare(fabric, m("6 oz"), tolerance("fabric_weight")))).toBe("yes");
    expect(fabric.text).toBe("200 gsm");
  });

  it("User's hip is recorded as 112 cm. Chart lists hip 44 in: that size fits, still shown as 112 cm", () => {
    const hip = m("112 cm");
    expect(outcome(compare(hip, m("44 in"), sizeTolerance()))).toBe("yes");
    expect(hip.text).toBe("112 cm");
  });

  it("Chart lists hip 44 in for size 18 and 46 in for size 20. Hip is 45 in: 18 is too small, 20 fits", () => {
    const hip = m("45 in");
    const size18 = compare(hip, m("44 in"), sizeTolerance());
    expect(size18).toEqual({ result: "over", by: { amount: 1, unit: "in" } });
    expect(outcome(compare(hip, m("46 in"), sizeTolerance()))).toBe("yes");
  });
});

describe("tolerance edges", () => {
  it("fabric width: 2 in either way fits, more doesn't", () => {
    const t = tolerance("fabric_width");
    expect(outcome(compare(m("62 in"), m("60 in"), t))).toBe("yes");
    expect(compare(m("57 in"), m("60 in"), t)).toEqual({ result: "short", by: { amount: 3, unit: "in" } });
    expect(compare(m("63 in"), m("60 in"), t)).toEqual({ result: "over", by: { amount: 3, unit: "in" } });
  });

  it("button diameter: within 1 mm", () => {
    const t = tolerance("button_diameter");
    expect(outcome(compare(m("11 mm"), m("1 cm"), t))).toBe("yes");
    expect(outcome(compare(m("12 mm"), m("1 cm"), t))).toBe("no");
  });

  it("fabric weight: within 10% either way", () => {
    const t = tolerance("fabric_weight");
    expect(outcome(compare(m("220 gsm"), m("200 gsm"), t))).toBe("yes");
    expect(outcome(compare(m("180 gsm"), m("200 gsm"), t))).toBe("yes");
    expect(outcome(compare(m("221 gsm"), m("200 gsm"), t))).toBe("no");
  });

  it("zipper length: equal or longer", () => {
    const t = tolerance("zipper_length");
    expect(outcome(compare(m("9 in"), m("9 in"), t))).toBe("yes");
    expect(outcome(compare(m("25 cm"), m("9 in"), t))).toBe("yes");
    expect(outcome(compare(m("8 in"), m("9 in"), t))).toBe("no");
  });

  it("size: exactly 1/4 in over still fits, more doesn't", () => {
    const t = sizeTolerance();
    expect(outcome(compare(m("44 1/4 in"), m("44 in"), t))).toBe("yes");
    expect(outcome(compare(m("44 3/8 in"), m("44 in"), t))).toBe("no");
    expect(outcome(compare(m("40 in"), m("44 in"), t))).toBe("yes");
  });
});

describe("amounts with no unit stay valid and can't be settled (UNIT-5)", () => {
  it("no unit on what you have", () => {
    const fabric = m("3");
    expect(fabric).toEqual({ amount: 3, unit: null, text: "3" });
    const c = compare(fabric, m("2 yd"), tolerance("fabric_amount"));
    expect(c).toEqual({ result: "no_unit", noUnit: ["have"] });
    expect(outcome(c)).toBe("unsure");
  });

  it("no unit on either", () => {
    expect(compare(m("3"), m("2"), tolerance("fabric_amount"))).toEqual({
      result: "no_unit",
      noUnit: ["have", "need"],
    });
  });

  it("a length against a fabric weight can't be settled", () => {
    const c = compare(m("2 yd"), m("200 gsm"), tolerance("fabric_weight"));
    expect(c).toEqual({ result: "different_kinds" });
    expect(outcome(c)).toBe("unsure");
  });
});
