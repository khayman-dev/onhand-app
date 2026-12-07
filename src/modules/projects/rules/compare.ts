import { units, type UnitCode } from "@/core/units/units";
import { convert } from "./convert";

/**
 * Compares two amounts using a tolerance from the collection type's rule set
 * (UNIT-4, UNIT-5, ARCH-3). The amounts are only read, never changed: the
 * stash item and the pattern keep showing what was entered (UNIT-1).
 */

/** An amount to compare. Matches the stored measurement shape; the text is optional. */
export type Amount = {
  amount: number;
  unit: UnitCode | null;
  text?: string;
};

/**
 * How close `have` must be to `need`. The rule names match the sewing
 * rule set in `supabase/seed-projects.sql`.
 */
export type Tolerance =
  /** `have` is equal to or more than `need`, such as fabric amount or zipper length. */
  | { rule: "at_least_required" }
  /** `have` is no more than `need` plus the amount, such as a body measurement against a size chart. */
  | { rule: "at_most"; amount: number; unit: UnitCode }
  /** `have` is within the amount of `need`, either way, such as fabric width or button diameter. */
  | { rule: "within"; amount: number; unit: UnitCode }
  /** `have` is within a percentage of `need`, either way, such as fabric weight. */
  | { rule: "within_percent"; percent: number };

export type Comparison =
  /** `have` meets `need`. */
  | { result: "meets" }
  /** `have` is less than `need`. `by` is the shortfall, in `need`'s unit. */
  | { result: "short"; by: Amount }
  /** `have` is more than `need` allows. `by` is the excess, in `need`'s unit. */
  | { result: "over"; by: Amount }
  /** One or both amounts are blank. */
  | { result: "missing"; missing: ("have" | "need")[] }
  /** One or both amounts have no unit, so they can't be compared (UNIT-5). */
  | { result: "no_unit"; noUnit: ("have" | "need")[] }
  /** The units measure different things, such as a length and a fabric weight. */
  | { result: "different_kinds" };

/**
 * Whether a comparison is a clear yes, a clear no, or can't be settled.
 * "Unsure" always becomes a possible match (UNIT-5). What a "no" becomes is
 * up to the match and size modules: a short fabric amount is a possible
 * match with the shortfall stated, not left out (match rules).
 */
export function outcome(c: Comparison): "yes" | "no" | "unsure" {
  if (c.result === "meets") return "yes";
  if (c.result === "short" || c.result === "over") return "no";
  return "unsure";
}

// Leaves room for rounding in conversions, so 1 cm meets exactly 10 mm.
const roundingRoom = 1e-9;

/**
 * Compares what you have with what's needed, after converting `have` to
 * `need`'s unit. Results that report a difference give it in `need`'s
 * unit, so a pattern's shortfall reads in the pattern's own unit.
 */
export function compare(
  have: Amount | null | undefined,
  need: Amount | null | undefined,
  tolerance: Tolerance,
): Comparison {
  const missing = [...(have ? [] : ["have" as const]), ...(need ? [] : ["need" as const])];
  if (!have || !need) return { result: "missing", missing };

  const noUnit = [...(have.unit ? [] : ["have" as const]), ...(need.unit ? [] : ["need" as const])];
  if (!have.unit || !need.unit) return { result: "no_unit", noUnit };

  const unit = need.unit;
  const haveAmount = convert(have.amount, have.unit, unit);
  if (haveAmount === null) return { result: "different_kinds" };

  const difference = haveAmount - need.amount;
  const room = roundingRoom * Math.max(1, Math.abs(need.amount));

  switch (tolerance.rule) {
    case "at_least_required":
      return difference >= -room ? { result: "meets" } : short(-difference, unit);

    case "at_most": {
      const allowed = convert(tolerance.amount, tolerance.unit, unit);
      if (allowed === null) return { result: "different_kinds" };
      return difference <= allowed + room ? { result: "meets" } : over(difference, unit);
    }

    case "within": {
      const allowed = convert(tolerance.amount, tolerance.unit, unit);
      if (allowed === null) return { result: "different_kinds" };
      if (Math.abs(difference) <= allowed + room) return { result: "meets" };
      return difference < 0 ? short(-difference, unit) : over(difference, unit);
    }

    case "within_percent": {
      const allowed = (Math.abs(need.amount) * tolerance.percent) / 100;
      if (Math.abs(difference) <= allowed + room) return { result: "meets" };
      return difference < 0 ? short(-difference, unit) : over(difference, unit);
    }
  }
}

function short(amount: number, unit: UnitCode): Comparison {
  return { result: "short", by: { amount, unit } };
}

function over(amount: number, unit: UnitCode): Comparison {
  return { result: "over", by: { amount, unit } };
}

/**
 * Reads a tolerance from rule set JSON, such as
 * `{"rule": "within", "amount": 2, "unit": "in"}`. Returns null for
 * anything it doesn't recognize, so a bad rule set can't pass for a real one.
 */
export function readTolerance(json: unknown): Tolerance | null {
  if (typeof json !== "object" || json === null) return null;
  const t = json as Record<string, unknown>;
  switch (t.rule) {
    case "at_least_required":
      return { rule: "at_least_required" };
    case "at_most":
    case "within":
      if (!isAmount(t.amount) || !isUnit(t.unit)) return null;
      return { rule: t.rule, amount: t.amount, unit: t.unit };
    case "within_percent":
      if (!isAmount(t.percent)) return null;
      return { rule: "within_percent", percent: t.percent };
    default:
      return null;
  }
}

/**
 * The size tolerance from the size rule set: a body measurement fits a size
 * when it's at or below the chart value, plus the tolerance (size rules,
 * such as `{"fits_when": "person_measurement_at_or_below_chart_value",
 * "tolerance": {"amount": 0.25, "unit": "in"}}`).
 */
export function readSizeTolerance(sizeRules: unknown): Tolerance | null {
  if (typeof sizeRules !== "object" || sizeRules === null) return null;
  const r = sizeRules as Record<string, unknown>;
  if (r.fits_when !== "person_measurement_at_or_below_chart_value") return null;
  const t = (r.tolerance ?? {}) as Record<string, unknown>;
  return readTolerance({ rule: "at_most", amount: t.amount, unit: t.unit });
}

function isAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isUnit(value: unknown): value is UnitCode {
  return typeof value === "string" && Object.hasOwn(units, value);
}
