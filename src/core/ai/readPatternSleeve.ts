import type { AttributeDefinition, Lists } from "@/core/attributes/types";
import { editableDefinitions } from "@/core/attributes/values";
import { parseChartAmount, parseFabricWidth, parseMeasurement, unlikelyWidth, type Measurement } from "@/core/units/parse";

export { parseFabricWidth } from "@/core/units/parse";
import { answerSchema, checkAnswer, type ProposedValue } from "./extractAttributes";
import type { JsonRequest } from "./claude";

/**
 * Reads a pattern from photos of its sleeve and/or instructions, up to six,
 * and proposes the pattern's details, including the whole yardage chart,
 * body measurement chart, and finished garment measurements (CAP-4). Provider-neutral: the caller passes in the
 * function that asks the model, so this file can be tested without a network.
 *
 * The result is only a proposal. Short details are reviewed one by one; the
 * charts are spot-checked (CAP-6, decision 0014). Nothing here saves anything.
 *
 * Amounts are read as the text printed on the sleeve, such as "2 3/8" and
 * "yd", then parsed by the app's own units parser, so every entry keeps its
 * amount, unit, and original text (UNIT-1).
 */

export type YardageEntry = {
  size: string;
  view: string | null;
  /** What the amount is for, as printed, such as "Fabric", "Contrast", "Lining", or "Fusible interfacing". */
  material: string;
  /** A nap note for the row, such as "with nap", from the chart's asterisks. Null if none. */
  nap: string | null;
  fabric_width: Measurement | null;
  /**
   * The size range this entry is in, as printed, such as "00-16" or "D cup",
   * when its chart has two size ranges that share sizes. Absent otherwise.
   */
  size_range?: string;
  amount: number;
  unit: string | null;
  original_text: string;
};

export type BodyMeasurementEntry = {
  size: string;
  /**
   * A value from the measurement_type list, such as "hip", when the printed
   * name matches exactly. Otherwise the name as printed, such as "Seat",
   * never matched to a similar measurement.
   */
  measurement_type: string;
  /**
   * The size range this entry is in, as printed, such as "00-16" or "D cup",
   * when its chart has two size ranges that share sizes. Absent otherwise.
   */
  size_range?: string;
  /** The single amount, or the top of a range such as "84-88 cm". */
  amount: number;
  /** The bottom of a range. Null for a single amount. */
  amount_min: number | null;
  unit: string | null;
  original_text: string;
};

export type FinishedMeasurementEntry = {
  size: string;
  view: string | null;
  /** As printed, such as "Bust" or "Back length from base of neck". */
  measurement: string;
  /**
   * The size range this entry is in, as printed, such as "00-16" or "D cup",
   * when its chart has two size ranges that share sizes. Absent otherwise.
   */
  size_range?: string;
  amount: number;
  amount_min: number | null;
  unit: string | null;
  original_text: string;
};

export type SleeveCharts = {
  views: { label: string; name: string }[];
  yardage_chart: YardageEntry[];
  body_measurement_chart: BodyMeasurementEntry[];
  finished_measurements: FinishedMeasurementEntry[];
  fabric_recommendations: { view: string | null; note: string }[];
  notions_required: { view: string | null; note: string }[];
};

export type SleeveProposal = {
  /** Short details, such as brand and pattern number, checked like typed values. */
  values: ProposedValue[];
  notes: string;
  charts: SleeveCharts;
  /**
   * Chart entries to check: amounts that couldn't be read as an amount and
   * unit, and rows the read couldn't place, such as two amounts for one size
   * with no fabric width.
   */
  toCheck: string[];
};

export type SleeveInput = {
  /** JPEG photos of the sleeve and/or instructions, up to six. */
  photos: Uint8Array[];
  definitions: AttributeDefinition[];
  lists: Lists;
};

const chartKeys = [
  "views",
  "yardage_chart",
  "body_measurement_chart",
  "finished_measurements",
  "fabric_recommendations",
  "notions_required",
] as const;

/** The most photos one read takes: the sleeve and/or instruction pages. */
export const maxSleevePhotos = 6;

export async function readPatternSleeveWith(
  readJson: (request: JsonRequest) => Promise<unknown>,
  input: SleeveInput,
): Promise<SleeveProposal> {
  const simple = editableDefinitions(input.definitions);
  const answer = await readJson({
    kind: "sleeve",
    images: input.photos,
    system: sleevePrompt(simple, input.lists),
    input: "Read this pattern. The photos show its sleeve and/or instruction pages.",
    schema: sleeveSchema(simple),
  });
  return checkSleeve(answer, input.definitions, input.lists);
}

const text = { type: "string" };
const entry = (properties: Record<string, unknown>) => ({
  type: "array",
  items: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
});

/** The answer's shape: the short details as in voice entry, plus each chart as rows of printed text. */
export function sleeveSchema(simple: AttributeDefinition[]): Record<string, unknown> {
  const base = answerSchema(simple) as { properties: Record<string, unknown>; required: string[] };
  const charts = {
    views: entry({ label: text, name: text }),
    yardage_chart: entry({ material: text, view: text, fabric_width: text, nap: text, size_range: text, size: text, amount: text, unit: text }),
    body_measurement_chart: entry({ size_range: text, size: text, measurement: text, amount: text, unit: text }),
    finished_measurements: entry({ size_range: text, size: text, view: text, measurement: text, amount: text, unit: text }),
    fabric_recommendations: entry({ view: text, note: text }),
    notions_required: entry({ view: text, note: text }),
  };
  return {
    type: "object",
    properties: { ...base.properties, ...charts },
    required: [...base.required, ...Object.keys(charts)],
    additionalProperties: false,
  };
}

/** What the read is given: photos, or pages and PDFs from the pattern's website. */
export type ReadSource = "photos" | "website";

const introFor: Record<ReadSource, string> = {
  photos:
    "You are reading a sewing pattern from photos. They may show the pattern's sleeve (front and back), its instruction pages, or both, in any order. Patterns vary a lot: read every chart wherever it appears.",
  website: [
    "You are reading a sewing pattern from its website: the pattern's page, and any size, measurement, or fabric chart documents it links to. Websites vary a lot: read every chart wherever it appears, on the page or in a document.",
    "Read only this pattern. Ignore other patterns, related products, reviews, bundles, classes, and shop or membership offers on the page.",
    "Pictures from the page may come after the documents, such as a product photo gallery. Read the charts in them like any other chart. Ignore pictures that aren't charts, such as garment photos. If a chart is only in a picture that isn't included, leave it out.",
    "If the same pattern is given in English and another language, read the English one.",
  ].join("\n"),
};

export function sleevePrompt(simple: AttributeDefinition[], lists: Lists, source: ReadSource = "photos"): string {
  const options = (listKey: string | null) =>
    (lists[listKey ?? ""] ?? []).map((v) => `${v.value} (${v.label})`).join(", ");
  const lines = simple.map((d) =>
    d.dataType !== "list"
      ? `- ${d.key} (${d.label})`
      : d.isMultiValue
        ? `- ${d.key} (${d.label}): every one that applies, separated by commas, from ${options(d.listKey)}`
        : `- ${d.key} (${d.label}): one of ${options(d.listKey)}`,
  );
  return [
    introFor[source],
    "Copy what is printed. Don't guess, convert, or fill in anything that isn't printed. Leave out anything you can't read clearly.",
    "",
    "Short details (the values list), using only these keys:",
    ...lines,
    "For a list detail, use the option code. For sizes, write the sizes printed, separated by commas, such as \"6, 8, 10, 12\".",
    "",
    "Charts. Read every row and every column, for every size, including the first size column. The charts of one pattern usually cover the same sizes:",
    "- views: each view or version, with its label (such as \"A\") and a short name or description. A pattern can hold several garments, such as a jacket, top, dress, skirt, and pants, each its own view. Find every view in the pattern's description and in the yardage chart's headings, such as \"JACKET A\" or \"SKIRT D\", not only in the labels on the front photos.",
    "- yardage_chart: one entry per material, view, fabric width, and size.",
    "  - How these charts are laid out: the sizes run across the top. Under each view there is one row of amounts per fabric width, and the width is printed once at the start of its row, such as 45\" or 60\". Every amount in that row belongs to that width. A view usually has two or more rows, one per width, so most sizes have two or more amounts. Give each its own entry with its row's width. Never leave fabric_width empty when the row starts with a width.",
    "  - If a later view's rows have no width printed, they use the widths of the rows above, in the same order.",
    "  - Some amounts are printed on one line instead of in the size columns, with one amount for every size, such as \"E 7/8 yd. of 45\" or 60\"\" or \"Interfacing 3/8 yd. of 20\" to 25\" lightweight fusible\". Read these too. Give one entry per size, each with the same amount, and write fabric_width as printed, such as 45\" or 60\" or 20\" to 25\". Use the line's label for view or material: \"E\" is a view, and \"Interfacing\" is a material, for the view it's printed under.",
    "  - Some charts give one amount for a group of sizes, such as \"00-6\" or \"8-16\". Give one entry per group, with size written as printed, such as \"00-6\".",
    "  - Read every row down to the bottom of the chart, including optional materials, facings, and interfacing rows, and lines under the chart with an amount, such as \"optional for sleeve head: 1/4 yard of fine mesh tulle\". Write \"(optional)\" after the material when the chart says it's optional, such as \"Alternate fabric for facings (optional)\".",
    "  - An amount can be a length in inches, such as 28\" of 22\" wide interfacing: write amount 28 and unit in.",
    "  - When the chart has a heading for each garment, such as \"JACKET A\", \"TOP B\", and \"DRESS C\", read the rows under every heading, all the way down, not only the first garment's.",
    "  - Every view in the views list usually has an amount. Check the whole chart, including single lines between and under the rows, before leaving a view out.",
    "  - material: what the rows are for, as printed in the chart's headings, such as \"Fabric\", \"Contrast\", \"Lining\", or \"Fusible interfacing\". Use \"Fabric\" for the main fabric.",
    "  - view: only the view's label, such as \"A\" or \"A, B\". Never put the material in view. Use an empty string if the chart has no views.",
    "  - nap: if this row's width has a mark such as * or **, write only the short explanation for that one mark, such as \"with nap\" or \"without nap\". Count the marks exactly: *, **, and *** are different marks with different meanings, so match the row's mark to the same number of marks in the legend. Never copy the whole legend. If the row has no mark, use an empty string.",
    "  - Write amount exactly as printed, such as \"2 3/8\" or \"1.6\", and unit as printed, such as \"yd\" or \"m\". Write fabric_width as printed without its marks, such as 45\", 44/45\" (fabric 44 or 45 inches wide), or 115 cm. Use an empty string for an empty cell.",
    "- When the same chart is printed twice, once in inches and yards and once in metric, read only the inches and yards one. Don't add the metric copy.",
    "- When a chart is printed in more than one language, such as French and English tables in one picture, read only the English one.",
    "- When a chart is printed in more than one unit system, such as centimeter and inch tables, read only the inches one.",
    "- Write a decimal comma as printed, such as \"0,85\".",
    "- A unit in a chart's heading, such as \"(in CM)\", may not be the unit of every amount. Write the unit the amounts are actually in: fabric amounts such as 0,85 or 2.4 are meters or yards, never centimeters, even when the heading says cm. The cm is then the fabric width's unit, such as 140 cm.",
    "- When sizes are printed in more than one system, such as EUR, US, and UK size rows over one chart, use the first row, the pattern's own sizes, as the size in every entry.",
    "- size_range: some charts hold two size ranges that share some sizes, such as sizes 00-16 and 12-30, or a B cup and a D cup range, often printed as two tables or two blocks of columns. In those charts, write the range's label as printed in every entry, such as \"00-16\" or \"D cup\", and read both ranges in full, even the sizes they share. If a range has no label, use its first and last size, such as \"12-30\". When a chart has one size range, use an empty string.",
    "- When a chart is printed again as an example, such as a copy with highlighted cells under \"Choosing a size\", read it only once.",
    "- body_measurement_chart: one entry per size and measurement, such as bust, waist, and hip. Write the measurement name exactly as printed, such as \"Seat\" or \"Hip - 9 in below waist\". Never change it to a similar measurement. Write amount and unit as printed, including a range such as \"84-88\". If the chart gives the unit once, such as \"(cm)\" in a heading, use it for every entry. If the chart gives both inches and centimeters, use inches.",
    "- finished_measurements: the finished garment measurements, one entry per size, view, and measurement, such as finished bust or back length. Write the view label, or an empty string if it applies to all views. Write measurement, amount, and unit as printed. Put these here, not in notes.",
    "- Skip size conversion tables, such as EUR, UK, and US size equivalents. Don't put them in notes either.",
    "- fabric_recommendations: the suggested fabrics, with the view they're for, or an empty string.",
    "- notions_required: the notions listed, such as \"7 in zipper\", with the view, or an empty string.",
    "",
    "Put anything else worth keeping in notes, such as the pattern's difficulty, the height it's drafted for, or a footnote that explains a measurement, such as \"Length: from centre back neck to centre back hem\". Leave notes blank otherwise.",
  ].join("\n");
}

/** Checks the answer: short details as typed values, and chart amounts through the units parser. */
export function checkSleeve(answer: unknown, definitions: AttributeDefinition[], lists: Lists): SleeveProposal {
  const short = checkAnswer(answer, definitions, lists);
  const a = (typeof answer === "object" && answer !== null ? answer : {}) as Record<string, unknown>;
  const rows = (key: string) => (Array.isArray(a[key]) ? (a[key] as unknown[]) : []).filter(isRecord);
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const orNull = (s: string) => (s === "" ? null : s);
  const toCheck: string[] = [];
  const has = new Set(definitions.map((d) => d.key));

  const amountOf = (amount: string, unit: string, where: string) => {
    // A dash or blank cell means the chart has no amount there.
    if (/^[-–—]?$/.test(amount)) return null;
    const original = [amount, unit].filter((s) => s !== "").join(" ");
    const parsed = parseMeasurement(original);
    if (parsed.ok && parsed.value) return parsed.value;
    if (original !== "") toCheck.push(`${where}: "${original}" couldn't be read as an amount.`);
    return null;
  };

  // Matched only when the printed name is exactly a list value, label, or
  // one of its other names in data, such as "Hips", ignoring case. "Seat"
  // or "Hip - 9\" below waist" stay as printed.
  const measurementTypes = lists[measurementListKey(definitions)] ?? [];
  const measurementType = (printed: string) => {
    const lower = printed.toLowerCase();
    const names = (v: (typeof measurementTypes)[number]) => [v.value, v.label, ...(v.aliases ?? [])].map((n) => n.toLowerCase());
    return measurementTypes.find((v) => names(v).includes(lower))?.value ?? printed;
  };
  const unknownNames: string[] = [];

  // Like amountOf, but also takes a range, such as "84-88 cm".
  const chartAmountOf = (amount: string, unit: string, where: string) => {
    if (/^[-–—]?$/.test(amount)) return null;
    const original = [amount, unit].filter((s) => s !== "").join(" ");
    const parsed = parseChartAmount(original);
    if (parsed) return parsed;
    toCheck.push(`${where}: "${original}" couldn't be read as an amount.`);
    return null;
  };

  // The pattern's single sizes, in printed order: from the body chart, the
  // finished measurements, and the sizes value.
  const sizesValue = short.values.find((v) => v.key === "sizes")?.value;
  const listedSizes: string[] = [];
  for (const size of [
    ...rows("body_measurement_chart").map((r) => str(r.size)),
    ...rows("finished_measurements").map((r) => str(r.size)),
    ...(Array.isArray(sizesValue) ? sizesValue.filter((v): v is string => typeof v === "string") : []),
  ]) {
    if (size && !listedSizes.includes(size)) listedSizes.push(size);
  }

  // An amount printed once for every size, such as "E 7/8 yd. of 45\" or 60\"",
  // may come back with no size. It applies to every size in the chart.
  const chartSizes: string[] = [];
  for (const key of ["yardage_chart", "body_measurement_chart"]) {
    for (const r of rows(key)) {
      for (const size of sizesIn(str(r.size), listedSizes)) {
        if (size && !chartSizes.includes(size)) chartSizes.push(size);
      }
    }
  }
  if (chartSizes.length === 0) chartSizes.push(...listedSizes);

  const yardage: YardageEntry[] = [];
  for (const r of rows("yardage_chart")) {
    const size = str(r.size);
    const view = orNull(str(r.view));
    const material = str(r.material) || "Fabric";
    const range = str(r.size_range);
    const where = `${material}${range ? `, sizes ${range}` : ""}${size ? `, size ${size}` : ""}${view ? `, view ${view}` : ""}`;
    const m = amountOf(str(r.amount), str(r.unit), where);
    if (!m) continue;
    // A size group, such as "00-6", is one amount for each size in it.
    const sizes = size ? sizesIn(size, listedSizes) : chartSizes;
    // "45\" or 60\"" means either width takes the same amount: one entry for each.
    const widths = alternativeWidths(str(r.fabric_width)).map(parseFabricWidth);
    for (const s of sizes) {
      for (const width of widths.length > 0 ? widths : [null]) {
        yardage.push({
          size: s,
          view,
          material,
          nap: orNull(str(r.nap)),
          fabric_width: width,
          ...(range ? { size_range: range } : {}),
          amount: m.amount,
          unit: m.unit,
          original_text: m.text,
        });
      }
    }
  }

  const body: BodyMeasurementEntry[] = [];
  for (const r of rows("body_measurement_chart")) {
    const size = str(r.size);
    const printed = str(r.measurement);
    const m = chartAmountOf(str(r.amount), str(r.unit), `Body ${printed || "measurement"}, size ${size}`);
    if (!size || !printed || !m) continue;
    const type = measurementType(printed);
    if (type === printed && !unknownNames.includes(printed)) unknownNames.push(printed);
    const range = str(r.size_range);
    body.push({ size, measurement_type: type, ...(range ? { size_range: range } : {}), amount: m.amount, amount_min: m.amount_min, unit: m.unit, original_text: m.text });
  }
  for (const name of unknownNames) {
    toCheck.push(`Body measurement "${name}" isn't one the app knows. Check what this pattern means by it.`);
  }

  const finished: FinishedMeasurementEntry[] = [];
  for (const r of rows("finished_measurements")) {
    const size = str(r.size);
    const view = orNull(str(r.view));
    const measurement = str(r.measurement);
    const m = chartAmountOf(str(r.amount), str(r.unit), `Finished ${measurement || "measurement"}, size ${size}`);
    if (!size || !measurement || !m) continue;
    const range = str(r.size_range);
    finished.push({ size, view, measurement, ...(range ? { size_range: range } : {}), amount: m.amount, amount_min: m.amount_min, unit: m.unit, original_text: m.text });
  }

  const charts: SleeveCharts = {
    views: rows("views")
      .map((r) => ({ label: str(r.label), name: str(r.name) }))
      .filter((v) => v.label !== "" || v.name !== ""),
    yardage_chart: yardage,
    body_measurement_chart: body,
    finished_measurements: finished,
    fabric_recommendations: rows("fabric_recommendations")
      .map((r) => ({ view: orNull(str(r.view)), note: str(r.note) }))
      .filter((f) => f.note !== ""),
    notions_required: rows("notions_required")
      .map((r) => ({ view: orNull(str(r.view)), note: str(r.note) }))
      .filter((n) => n.note !== ""),
  };
  // A range label is kept only in a chart with two or more ranges (product owner, 2026-12-07).
  for (const key of ["yardage_chart", "body_measurement_chart", "finished_measurements"] as const) {
    const entries: { size_range?: string }[] = charts[key];
    if (sizeRanges(entries).length < 2) for (const e of entries) delete e.size_range;
  }

  // Only the charts this item type has.
  for (const key of chartKeys) if (!has.has(key)) charts[key] = [] as never;

  // A width that's probably misread, such as 0.98", is listed once per width.
  const oddWidths = new Set<string>();
  for (const e of charts.yardage_chart) {
    if (e.fabric_width && unlikelyWidth(e.fabric_width)) oddWidths.add(e.fabric_width.text);
  }
  for (const w of oddWidths) toCheck.push(`Fabric width "${w}" looks unlikely. Check the chart's widths.`);

  // The yardage and body charts usually cover the same sizes. A size in one
  // but not the other was probably missed, such as the first column.
  if (charts.yardage_chart.length > 0 && charts.body_measurement_chart.length > 0) {
    const yardageSizes = new Set(charts.yardage_chart.map((e) => e.size));
    const bodySizes = new Set(charts.body_measurement_chart.map((e) => e.size));
    const missing = (from: Set<string>, other: Set<string>) => [...other].filter((size) => !from.has(size));
    const sizeList = (sizes: string[]) => `size${sizes.length > 1 ? "s" : ""} ${sizes.join(", ")}`;
    const noYardage = missing(yardageSizes, bodySizes);
    const noBody = missing(bodySizes, yardageSizes);
    if (noYardage.length > 0) toCheck.push(`The yardage chart has no amounts for ${sizeList(noYardage)}. Check the chart.`);
    if (noBody.length > 0) toCheck.push(`The body measurement chart has no measurements for ${sizeList(noBody)}. Check the chart.`);
  }

  // A fabric amount under 10 cm is almost certainly in meters, such as 0,85
  // under a chart heading that says "(in CM)". Listed once per material.
  const tinyAmounts = new Map<string, string>();
  for (const e of charts.yardage_chart) {
    const small = (e.unit === "cm" && e.amount < 10) || e.unit === "mm";
    if (small && !tinyAmounts.has(e.material)) tinyAmounts.set(e.material, e.original_text);
  }
  for (const [material, text] of tinyAmounts) {
    toCheck.push(`${material}: "${text}" is very little fabric. The chart's amounts may be in meters; check the unit.`);
  }

  // A view with no yardage was probably missed, such as one printed on a single line.
  if (has.has("views") && has.has("yardage_chart") && charts.yardage_chart.length > 0) {
    const covered = new Set(charts.yardage_chart.flatMap((e) => viewLabels(e.view ?? "")));
    for (const v of charts.views) {
      if (v.label && !covered.has(v.label.toUpperCase())) {
        toCheck.push(`View ${v.label} has no yardage. Check the chart for its amounts.`);
      }
    }
  }

  // Two amounts for the same size with no width to tell them apart can't be used.
  const seen = new Map<string, number>();
  for (const e of charts.yardage_chart) {
    if (e.fabric_width) continue;
    const key = `${e.material}|${e.view ?? ""}|${e.size}|${e.size_range ?? ""}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const [key, count] of seen) {
    if (count < 2) continue;
    const [material, view, size, range] = key.split("|");
    toCheck.push(`${material}${range ? `, sizes ${range}` : ""}, size ${size}${view ? `, view ${view}` : ""}: ${count} amounts but no fabric width.`);
  }

  return { values: short.values, notes: short.notes, charts, toCheck };
}

/** A chart's size range labels, in the order first read. Empty for a chart with one range. */
export function sizeRanges(entries: { size_range?: string | null }[]): string[] {
  const ranges: string[] = [];
  for (const e of entries) if (e.size_range && !ranges.includes(e.size_range)) ranges.push(e.size_range);
  return ranges;
}

/**
 * The sizes in a size group printed in a chart, such as "00-6" or "8 – 16",
 * when both ends are sizes the pattern lists: "00-6" is 00, 0, 2, 4, 6.
 * Anything else is one size, as printed.
 */
export function sizesIn(size: string, listedSizes: string[]): string[] {
  const m = /^(.+?)\s*[-–—]\s*(.+)$/.exec(size);
  if (!m) return [size];
  const first = listedSizes.indexOf(m[1].trim());
  const last = listedSizes.indexOf(m[2].trim());
  if (first === -1 || last === -1 || last < first) return [size];
  return listedSizes.slice(first, last + 1);
}

/**
 * Splits a width printed as alternatives with "or", such as 45" or 60"**,
 * into one width each. A width with no unit, such as the 45 in "45 or 60\"",
 * takes the unit printed on the last one.
 */
export function alternativeWidths(printed: string): string[] {
  const parts = printed.split(/\s+or\s+/i).map((p) => p.trim()).filter((p) => p !== "");
  if (parts.length < 2) return parts;
  const unit = /[\d.]\s*([^\d\s*][^*]*)\**$/.exec(parts[parts.length - 1])?.[1]?.trim() ?? "";
  return parts.map((p) => (unit && /^[\d.\/\s]+$/.test(p) ? `${p}${unit === '"' ? "" : " "}${unit}` : p));
}

/** The view labels in a yardage entry's view, such as "B, C" or "B and C". */
function viewLabels(view: string): string[] {
  return view
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((v) => v.trim().toUpperCase())
    .filter((v) => v !== "");
}

function measurementListKey(definitions: AttributeDefinition[]): string {
  const chart = definitions.find((d) => d.key === "body_measurement_chart");
  const key = chart?.config.measurement_type_list;
  return typeof key === "string" ? key : "measurement_type";
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
