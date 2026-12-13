/**
 * Lays out a pattern chart the way most sleeves print it: sizes across the
 * top, one row per width or measurement, and the unit once at the end of
 * the row. Pure functions, so the test page, the review screen, and the
 * item screen all show charts the same way.
 */

export type GridRow = {
  label: string;
  /** One cell per size, in the same order as the sizes. Null for no entry. */
  cells: (string | null)[];
  /** The row's unit, shown once at its end, such as "yd". Null when cells differ or have none. */
  unit: string | null;
};

type Entry = { size: string; original_text: string; unit: string | null };

/** Which row an entry is in: everything about it but its size and amount. */
const amountFields = new Set(["size", "amount", "amount_min", "unit", "original_text"]);
function rowOf(entry: object): string {
  // Keys sorted, so entries made in different ways still match.
  const stable = (v: unknown): unknown =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.entries(v)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([k, x]) => [k, stable(x)])
      : v;
  // A field left undefined, such as no size range, is the same as no field.
  return JSON.stringify(stable(Object.fromEntries(Object.entries(entry).filter(([k, v]) => !amountFields.has(k) && v !== undefined))));
}

/**
 * Sizes in the sleeve's order, the order first read. Entries come row by row,
 * so a size that only some rows or charts have goes where its row puts it:
 * right after the size before it in that row, or, first in its row, in front
 * of the size after it. With rows "8 10" and "6 8 10", 6 goes first.
 */
export function sizeOrder(...charts: { size: string }[][]): string[] {
  // Each run is a row: a new row, or a size already in the run, starts a new one.
  const runs: string[][] = [];
  let lastRow: string | null = null;
  for (const entry of charts.flat()) {
    const row = rowOf(entry);
    const run = runs.at(-1);
    if (run && row === lastRow && !run.includes(entry.size)) run.push(entry.size);
    else runs.push([entry.size]);
    lastRow = row;
  }
  const order: string[] = [];
  for (const run of runs) {
    run.forEach((size, i) => {
      if (order.includes(size)) return;
      const before = i > 0 ? order.indexOf(run[i - 1]) : -1;
      const after = run.slice(i + 1).find((s) => order.includes(s));
      if (before >= 0) order.splice(before + 1, 0, size);
      else if (after !== undefined) order.splice(order.indexOf(after), 0, size);
      else order.push(size);
    });
  }
  return order;
}

/**
 * The sizes a size group such as "6-22" or "00-6" covers, when both ends are
 * sizes in the chart's order. Null for a single size.
 */
export function groupSizes(size: string, sizes: string[]): string[] | null {
  const ends = size.split(/\s*[-–]\s*/);
  if (ends.length !== 2) return null;
  const from = sizes.indexOf(ends[0]);
  const to = sizes.indexOf(ends[1]);
  return from >= 0 && to > from ? sizes.slice(from, to + 1) : null;
}

/**
 * The sizes in one size range of a chart, such as Seamwork's 12-30, in the
 * chart's size order: from the first to the last size its entries have, so a
 * size missing in between still gets a column. With no range, all the sizes.
 */
export function sizesInRange(range: string | null | undefined, entries: { size: string; size_range?: string | null }[], sizes: string[]): string[] {
  if (!range) return sizes;
  const at = entries.filter((e) => e.size_range === range).map((e) => sizes.indexOf(e.size)).filter((i) => i >= 0);
  if (at.length === 0) return [];
  return sizes.slice(Math.min(...at), Math.max(...at) + 1);
}

const vulgar: Record<string, string> = {
  "1/2": "½", "1/3": "⅓", "2/3": "⅔", "1/4": "¼", "3/4": "¾", "1/5": "⅕", "2/5": "⅖", "3/5": "⅗", "4/5": "⅘",
  "1/6": "⅙", "5/6": "⅚", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞",
};

/**
 * The amount as printed, without its unit, written like a sleeve: "2 5/8 Yd"
 * → "2⅝", "84-88 cm" → "84-88". What's stored is unchanged (UNIT-1).
 */
export function amountOnly(text: string): string {
  const amount = text
    .trim()
    .replace(/\s*[A-Za-z"”″][A-Za-z.]*\s*$/, "") // A unit at the end, such as "yd", "In", or ".
    .trim();
  return amount.replace(/(\d+)?[\s-]*\b(\d)\s*\/\s*(\d)\b/g, (whole, w: string | undefined, top: string, bottom: string) => {
    const glyph = vulgar[`${top}/${bottom}`];
    if (!glyph) return whole;
    return `${w ?? ""}${glyph}`;
  });
}

/**
 * Rows of a chart, one per row key in the order first read, with a cell per
 * size. The unit goes at the end of the row when every entry in it shares one.
 */
export function gridRows<T extends Entry>(entries: T[], sizes: string[], rowLabel: (entry: T) => string): GridRow[] {
  const rows = new Map<string, T[]>();
  for (const e of entries) rows.set(rowLabel(e), [...(rows.get(rowLabel(e)) ?? []), e]);
  return [...rows.entries()].map(([label, items]) => {
    const unitsInRow = new Set(items.map((e) => e.unit));
    const unit = unitsInRow.size === 1 ? [...unitsInRow][0] : null;
    return {
      label,
      unit,
      cells: sizes.map((size) => {
        const e = items.find((x) => x.size === size);
        if (!e) return null;
        // With one unit for the row, cells show only the amount.
        return unit ? amountOnly(e.original_text) : e.original_text;
      }),
    };
  });
}

/** A fabric width as printed, written like a sleeve: "45 in" → 45", "44/45"" stays, "115 cm" stays. */
export function widthLabel(width: { text: string } | null): string {
  if (!width) return "No width";
  return width.text.trim().replace(/\s*(?:in|inch|inches)\.?$/i, '"');
}
