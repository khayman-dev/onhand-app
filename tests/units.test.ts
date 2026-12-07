import { describe, expect, it } from "vitest";
import { parseMeasurement } from "@/core/units/parse";

const ok = (input: string, allowed?: string[] | null) => {
  const result = parseMeasurement(input, allowed);
  if (!result.ok) throw new Error(`Expected "${input}" to parse: ${result.error}`);
  return result.value;
};
const error = (input: string, allowed?: string[] | null) => {
  const result = parseMeasurement(input, allowed);
  if (result.ok) throw new Error(`Expected "${input}" to fail`);
  return result.error;
};

describe("keeps exactly what was typed (UNIT-1)", () => {
  it.each(["2 1/2 yd", "2.5 yards", "about 2 m", "45\"", "  3/8 in  "])("%s", (input) => {
    expect(ok(input)?.text).toBe(input.trim());
  });
});

describe("mixed units across items (UNIT-2)", () => {
  it.each([
    ["2 yd", 2, "yd"],
    ["2 yards", 2, "yd"],
    ["1 yard", 1, "yd"],
    ["2 m", 2, "m"],
    ["1.5 metres", 1.5, "m"],
    ["45 in", 45, "in"],
    ["45 inches", 45, "in"],
    ['45"', 45, "in"],
    ["150 cm", 150, "cm"],
    ["10 mm", 10, "mm"],
    ["6 oz", 6, "oz"],
    ["200 gsm", 200, "gsm"],
    ["200 g/m²", 200, "gsm"],
    ["2yd", 2, "yd"],
    ["1.5M", 1.5, "m"],
    ["12 in.", 12, "in"],
  ] as const)("%s → %s %s", (input, amount, unit) => {
    expect(ok(input)).toMatchObject({ amount, unit });
  });
});

describe("decimals and common fractions (UNIT-3)", () => {
  it.each([
    ["1.5 yd", 1.5],
    [".5 yd", 0.5],
    ["3/8 in", 0.375],
    ["2 1/2 yd", 2.5],
    ["2-1/2 yd", 2.5],
    ["2 1 / 4 yd", 2.25],
    ["2½ yd", 2.5],
    ["2 ½ yd", 2.5],
    ["¾ yd", 0.75],
    ["⅝ in", 0.625],
    ["0 yd", 0],
  ] as const)("%s → %s", (input, amount) => {
    expect(ok(input)?.amount).toBeCloseTo(amount, 10);
  });
});

describe("decimal commas, as printed in many countries", () => {
  it.each([
    ["0,85 m", 0.85],
    ["1,5 m", 1.5],
    ["about 2,25 m", 2.25],
  ] as const)("%s → %s, keeping the comma in the text", (input, amount) => {
    expect(ok(input)).toEqual({ amount, unit: "m", text: input });
  });

  it("doesn't read a thousands comma as a decimal", () => {
    expect(() => ok("1,250 m")).toThrow();
  });
});

describe("no unit is still valid (UNIT-5)", () => {
  it("keeps a plain number with no unit", () => {
    expect(ok("12")).toEqual({ amount: 12, unit: null, text: "12" });
  });

  it("keeps a plain number even where units are listed", () => {
    expect(ok("2.5", ["yd", "m"])).toEqual({ amount: 2.5, unit: null, text: "2.5" });
  });
});

describe("requirements Section 8 (core)", () => {
  it('"about two meters" is 2 m and displays as 2 m', () => {
    // Words to numbers is the AI's job in M2. The parser handles the typed form.
    expect(ok("about 2 m")).toEqual({ amount: 2, unit: "m", text: "about 2 m" });
  });

  it("two cuts keep their own units", () => {
    expect([ok("2 m"), ok("2 yd")].map((m) => [m?.amount, m?.unit])).toEqual([
      [2, "m"],
      [2, "yd"],
    ]);
  });

  it("10 mm buttons stay 10 mm, not converted", () => {
    expect(ok("10 mm", ["in", "mm", "cm"])).toEqual({ amount: 10, unit: "mm", text: "10 mm" });
  });
});

describe("allowed units for an attribute", () => {
  it("accepts a unit the attribute allows", () => {
    expect(ok("150 cm", ["in", "cm"])?.unit).toBe("cm");
  });

  it("refuses one it doesn't, and says which to use", () => {
    expect(error("2 yd", ["in", "cm"])).toBe("Use in or cm here.");
  });

  it("allows any known unit when the attribute lists none", () => {
    expect(ok("3 yd", null)?.unit).toBe("yd");
  });
});

describe("blank and unreadable input", () => {
  it("treats blank as nothing to store", () => {
    expect(parseMeasurement("   ")).toEqual({ ok: true, value: null });
  });

  it.each([
    ["yd", /Start with a number/],
    ["two yards", /Start with a number/],
    ["-2 yd", /Start with a number/],
    ["2 pieces", /"pieces" isn't a unit/],
    ["1 yd 18 in", /one amount and one unit/],
    ["2-3 yd", /one amount and one unit/],
    ["1,250 m", /one amount and one unit/],
    ["3/0 in", /bottom number/],
  ] as const)("%s", (input, message) => {
    expect(error(input)).toMatch(message);
  });
});
