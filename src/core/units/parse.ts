import { unitFromSpelling, units, type UnitCode } from "./units";

/**
 * A measurement as stored: the amount, the unit, and exactly what the user
 * entered (UNIT-1). The text is what the app shows; it is never rewritten.
 * A measurement with no unit is still valid (UNIT-5).
 */
export type Measurement = {
  amount: number;
  unit: UnitCode | null;
  text: string;
};

export type ParseResult =
  | { ok: true; value: Measurement }
  | { ok: true; value: null } // Blank input: nothing to store.
  | { ok: false; error: string };

const unicodeFractions: Record<string, number> = {
  "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4,
  "⅕": 1 / 5, "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5, "⅙": 1 / 6, "⅚": 5 / 6,
  "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8,
};
const unicodeFractionClass = `[${Object.keys(unicodeFractions).join("")}]`;

// Words people put in front of an amount. Dropped for parsing; kept in the text.
const hedges = /^(?:about|approx\.?|approximately|around|roughly|~|ca\.?)\s*/i;

// Amount forms: "2 1/2", "2-1/2", "2½", "½", "3/8", "1.5", ".5", "2".
// A decimal comma, "1,5", is read as "1.5" before this pattern.
const amountPattern = new RegExp(
  "^(" +
    `\\d+(?:\\s+|-)\\d+\\s*/\\s*\\d+` + // whole and fraction: 2 1/2, 2-1/2
    `|\\d+\\s*${unicodeFractionClass}` + // whole and unicode fraction: 2½
    `|${unicodeFractionClass}` + // unicode fraction: ½
    `|\\d+\\s*/\\s*\\d+` + // fraction: 3/8
    `|\\d*\\.\\d+|\\d+\\.?` + // decimal or whole: 1.5, .5, 2
  ")\\s*(.*)$",
);

/**
 * Reads a measurement typed by the user, such as "2 1/2 yd", "45 in",
 * "1.5 m", "3/8 in", or "200 gsm" (UNIT-1 to UNIT-3).
 *
 * `allowedUnits` comes from the attribute's definition. Null or empty
 * means any known unit, or none.
 */
export function parseMeasurement(input: string, allowedUnits?: readonly string[] | null): ParseResult {
  const text = input.trim();
  if (text === "") return { ok: true, value: null };

  // A decimal comma, as in "0,85" or "1,5 m": one or two digits after the
  // comma. The text keeps the comma as entered.
  const body = text.replace(hedges, "").trim().replace(/^(\d+),(\d{1,2})(?!\d)/, "$1.$2");
  const match = amountPattern.exec(body);
  if (!match) {
    return { ok: false, error: `Start with a number, such as "2 1/2 yd" or "1.5 m".` };
  }

  const amount = readAmount(match[1]);
  if (amount === null) return { ok: false, error: "That fraction can't be read. Check the bottom number." };

  const unitText = match[2].trim();
  let unit: UnitCode | null = null;
  if (unitText !== "") {
    const found = unitFromSpelling(unitText);
    if (!found) {
      if (/\d/.test(unitText)) {
        return { ok: false, error: "Enter one amount and one unit, such as \"1.5 yd\"." };
      }
      return { ok: false, error: `"${unitText}" isn't a unit the app knows. Try ${listUnits(allowedUnits)}.` };
    }
    unit = found;
  }

  if (unit && allowedUnits && allowedUnits.length > 0 && !allowedUnits.includes(unit)) {
    return { ok: false, error: `Use ${listUnits(allowedUnits)} here.` };
  }

  return { ok: true, value: { amount, unit, text } };
}

function readAmount(raw: string): number | null {
  const s = raw.replace(/\s+/g, " ").trim();

  // Whole number and fraction, with a space or hyphen: "2 1/2", "2-1/2".
  let m = /^(\d+)[ -](\d+) ?\/ ?(\d+)$/.exec(s);
  if (m) return fraction(Number(m[2]), Number(m[3]), Number(m[1]));

  // Whole number and unicode fraction: "2½", "2 ½".
  m = new RegExp(`^(\\d+) ?(${unicodeFractionClass})$`).exec(s);
  if (m) return Number(m[1]) + unicodeFractions[m[2]];

  if (s in unicodeFractions) return unicodeFractions[s];

  // Fraction: "3/8".
  m = /^(\d+) ?\/ ?(\d+)$/.exec(s);
  if (m) return fraction(Number(m[1]), Number(m[2]), 0);

  const n = Number(s.endsWith(".") ? s.slice(0, -1) : s);
  return Number.isFinite(n) ? n : null;
}

function fraction(top: number, bottom: number, whole: number): number | null {
  if (bottom === 0) return null;
  return whole + top / bottom;
}

function listUnits(allowed?: readonly string[] | null): string {
  const codes = allowed && allowed.length > 0 ? allowed : Object.keys(units);
  const labels = codes.map((c) => (c in units ? units[c as UnitCode].label : c));
  return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}`;
}

/** A chart value that may be one amount or a range, such as "84-88 cm" (UNIT-1). */
export type ChartAmount = {
  /** The single amount, or the top of a range. */
  amount: number;
  /** The bottom of a range. Null for a single amount. */
  amount_min: number | null;
  unit: UnitCode | null;
  text: string;
};

// "84-88 cm", "84 – 88cm", "32 1/2-33 in", "29 1/2-30 1/2 in", "39-41½".
// A hyphen inside "2-1/2" is a whole number and fraction, so the top of a
// range can't start with a bare fraction such as "1/2"; it may end in one.
const rangePattern = /^(.+?[\d½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])\s*[-–—]\s*(?!\d+\s*\/)(\d.*?)(?:\s*([A-Za-z"”″].*))?$/;

/**
 * Reads a chart value: one amount, such as "36 in", or a range, such as
 * "84-88 cm". The unit after a range applies to both ends.
 */
export function parseChartAmount(input: string): ChartAmount | null {
  const text = input.trim();
  const single = parseMeasurement(text);
  if (single.ok && single.value) return { ...single.value, amount_min: null };

  const m = rangePattern.exec(text);
  if (!m) return null;
  const unit = m[3]?.trim() ?? "";
  const low = parseMeasurement(`${m[1]} ${unit}`.trim());
  const high = parseMeasurement(`${m[2]} ${unit}`.trim());
  if (!low.ok || !low.value || !high.ok || !high.value) return null;
  if (low.value.amount > high.value.amount) return null;
  return { amount: high.value.amount, amount_min: low.value.amount, unit: high.value.unit, text };
}

/** Fabric widths outside this range, in inches, are flagged as unlikely misreads. */
const likelyWidthInches: [number, number] = [20, 120];

/**
 * Reads a fabric width as printed: 45", 115 cm, or alternative widths such
 * as 44/45" (fabric 44 or 45 inches wide), which isn't a fraction. For
 * alternatives the narrower width is the amount, since it needs the most
 * fabric. A range of widths, such as 20" to 25", is read the same way. The
 * text as printed is kept (UNIT-1).
 */
export function parseFabricWidth(printed: string): Measurement | null {
  const text = printed.replace(/[*]+/g, "").trim();
  if (text === "") return null;
  const alternatives = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*(.*)$/.exec(text);
  if (alternatives && Number(alternatives[1]) >= 10) {
    const unit = parseMeasurement(`1 ${alternatives[3].replace(/^["”″]$/, "in")}`.trim());
    return {
      amount: Math.min(Number(alternatives[1]), Number(alternatives[2])),
      unit: unit.ok && unit.value ? unit.value.unit : "in",
      text,
    };
  }
  // A range of widths, such as 20" to 25" for interfacing: the narrower width
  // is the amount, as for alternatives.
  const range = /^(.+?)\s+to\s+(.+)$/i.exec(text);
  if (range) {
    const low = parseFabricWidth(range[1]);
    const high = parseFabricWidth(range[2]);
    if (low && high) {
      const unit = low.unit ?? high.unit;
      return { amount: Math.min(low.amount, high.amount), unit, text };
    }
  }
  const single = parseMeasurement(text.replace(/["”″]$/, " in"));
  return single.ok && single.value ? { ...single.value, text } : null;
}

/** A width that's probably a misread, such as one under 20" or over 120". */
export function unlikelyWidth(width: Measurement): boolean {
  const inches = width.unit === "cm" ? width.amount / 2.54 : width.unit === "m" ? width.amount * 39.37 : width.amount;
  return width.unit !== null && (inches < likelyWidthInches[0] || inches > likelyWidthInches[1]);
}
