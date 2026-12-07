import type { UnitCode } from "@/core/units/units";

/**
 * Unit conversion for matching and size suggestions (UNIT-4).
 *
 * Conversions are only ever worked out for a comparison. Nothing here
 * changes a saved measurement: callers keep showing the amount, unit, and
 * text the user entered (UNIT-1).
 */

/** Lengths and fabric weights can't be compared with each other. */
export type UnitKind = "length" | "weight";

/**
 * Each unit's kind and its size in that kind's base unit: millimeters for
 * lengths, grams per square meter for fabric weights. Fabric weight in oz
 * means ounces per square yard, as printed on fabric and pattern sleeves.
 */
const unitSizes: Record<UnitCode, { kind: UnitKind; base: number }> = {
  yd: { kind: "length", base: 914.4 },
  m: { kind: "length", base: 1000 },
  in: { kind: "length", base: 25.4 },
  cm: { kind: "length", base: 10 },
  mm: { kind: "length", base: 1 },
  // 1 oz = 28.349523125 g, and 1 sq yd = 0.83612736 sq m.
  oz: { kind: "weight", base: 28.349523125 / 0.83612736 },
  gsm: { kind: "weight", base: 1 },
};

export function unitKind(unit: UnitCode): UnitKind {
  return unitSizes[unit].kind;
}

/**
 * Converts an amount from one unit to another, such as 2 m to yd. Returns
 * null when the units measure different things, such as yd and gsm.
 */
export function convert(amount: number, from: UnitCode, to: UnitCode): number | null {
  if (from === to) return amount;
  const a = unitSizes[from];
  const b = unitSizes[to];
  if (a.kind !== b.kind) return null;
  return (amount * a.base) / b.base;
}
