import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { groupSizes } from "@/core/attributes/chartGrid";
import { units, type UnitCode } from "@/core/units/units";
import type { AdviceLists, FabricAdvice, Weight, WordList } from "./advice";
import { compare, readTolerance, type Amount, type Comparison, type Tolerance } from "./compare";
import { convert } from "./convert";
import { viewLabels, yardageFor, type Selection } from "./yardage";

/**
 * Whether a stash fabric fits a pattern (MATCH-1, MATCH-2, MATCH-5), using the
 * match rules in requirements Section 7B and the sewing match rule set.
 *
 * - Match: every value the pattern asks for is there and meets it.
 * - Possible match: something is blank, can't be checked, or the amount is
 *   short. The reasons say what's blank or how much more is needed.
 * - Left out: a value conflicts, such as a woven fabric for a knit pattern.
 *
 * Amounts are converted only to compare them. Every reason shows the values
 * as they were entered, and shortfalls are given in the pattern's unit (UNIT-4).
 */

/**
 * Match, Possible match, not enough to tell, or left out (MATCH-5). A
 * possible match needs at least one thing that fits; with only blanks or
 * things that can't be checked, it's not enough to tell (product owner, 2026-12-15).
 */
export type MatchResult = "match" | "possible" | "unclear" | "left_out";

/** What a reason is about. */
export type ReasonTopic =
  | "advice"
  | "fabric_type"
  | "fiber"
  | "construction"
  | "stretch"
  | "weight"
  | "width"
  | "amount"
  | "notion"
  | "zipper_type"
  | "application"
  | "length"
  | "diameter"
  | "quantity"
  | "size";

/**
 * One reason for a result: met, blank (nothing entered), short (not enough),
 * unsure (can't be checked), or conflict (doesn't fit).
 */
export type Reason = {
  topic: ReasonTopic;
  status: "met" | "blank" | "short" | "unsure" | "conflict";
  /** Plain words to show, such as "Fabric type: lawn, as recommended." */
  text: string;
};

/** The match rule set's settings (ARCH-3). */
export type MatchRules = {
  fabricAmount: Tolerance;
  fabricWidth: Tolerance;
  fabricWeight: Tolerance;
  interfacingAmount: Tolerance;
  interfacingWidth: Tolerance;
  buttonDiameter: Tolerance;
  zipperLength: Tolerance;
  /** The weight labels that compare only with each other, such as light, medium, and heavy. */
  weightLabels: string[];
  /** The fabric types each construction covers, such as woven: poplin and lawn, to fill in a blank construction. */
  constructionByFabricType: Record<string, string[]>;
};

/** Reads the match rule set's JSON. Returns null when a tolerance is missing. */
export function readMatchRules(json: unknown): MatchRules | null {
  if (typeof json !== "object" || json === null) return null;
  const r = json as Record<string, unknown>;
  const t = (typeof r.tolerances === "object" && r.tolerances !== null ? r.tolerances : {}) as Record<string, unknown>;
  const fabricAmount = readTolerance(t.fabric_amount);
  const fabricWidth = readTolerance(t.fabric_width);
  const fabricWeight = readTolerance(t.fabric_weight);
  const interfacingAmount = readTolerance(t.interfacing_amount);
  const interfacingWidth = readTolerance(t.interfacing_width);
  const buttonDiameter = readTolerance(t.button_diameter);
  const zipperLength = readTolerance(t.zipper_length);
  if (!fabricAmount || !fabricWidth || !fabricWeight) return null;
  if (!interfacingAmount || !interfacingWidth || !buttonDiameter || !zipperLength) return null;
  const weightLabels = Array.isArray(r.weight_labels) ? r.weight_labels.filter((l): l is string => typeof l === "string") : [];
  const byType = (typeof r.construction_by_fabric_type === "object" && r.construction_by_fabric_type !== null ? r.construction_by_fabric_type : {}) as Record<string, unknown>;
  const constructionByFabricType = Object.fromEntries(
    Object.entries(byType).map(([c, types]) => [c, Array.isArray(types) ? types.filter((t): t is string => typeof t === "string") : []]),
  );
  return { fabricAmount, fabricWidth, fabricWeight, interfacingAmount, interfacingWidth, buttonDiameter, zipperLength, weightLabels, constructionByFabricType };
}

/** What the stash fabric has, from its attributes. Blank values are empty or null. */
export type Fabric = {
  fabricTypes: string[];
  fibers: string[];
  constructions: string[];
  stretchPercent: number | null;
  weight: Weight | null;
  yardage: Amount | null;
  width: Amount | null;
};

/** Reads a fabric's saved attributes, such as `{fiber: ["cotton"], width: {amount: 58, unit: "in", text: "58 in"}}`. */
export function fabricFrom(attributes: Record<string, unknown>): Fabric {
  return {
    fabricTypes: values(attributes.fabric_type),
    fibers: values(attributes.fiber),
    constructions: values(attributes.construction),
    stretchPercent: typeof attributes.stretch_percent === "number" ? attributes.stretch_percent : null,
    weight: weightFrom(attributes.weight),
    yardage: amountFrom(attributes.yardage),
    width: amountFrom(attributes.width),
  };
}

function values(value: unknown): string[] {
  if (typeof value === "string" && value !== "") return [value];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v !== "") : [];
}

/** Reads a saved measurement, `{amount, unit, text}`. A unit the app doesn't know reads as no unit. */
export function amountFrom(value: unknown): Amount | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.amount !== "number" || !Number.isFinite(v.amount)) return null;
  const unit = typeof v.unit === "string" && Object.hasOwn(units, v.unit) ? (v.unit as UnitCode) : null;
  return { amount: v.amount, unit, text: typeof v.text === "string" ? v.text : undefined };
}

function weightFrom(value: unknown): Weight | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.label === "string" && v.label !== "") return { label: v.label };
  const a = amountFrom(value);
  return a && a.unit ? { amount: a.amount, unit: a.unit, text: a.text ?? `${a.amount} ${a.unit}` } : null;
}

/** What the pattern asks for, for the sizes and views being made. */
export type PatternNeeds = {
  /** The fabric advice, read with `readFabricAdvice`. */
  advice: FabricAdvice[];
  yardage: readonly YardageEntry[];
  /** The pattern's sizes in order, to read size groups such as "6-22". */
  sizeOrder: readonly string[];
  /** The sizes to make. Null, or no sizes, means none selected: the whole chart's range is used. */
  selection: Selection | null;
  /** View labels such as "A". Empty means none chosen. */
  views: readonly string[];
};

export type FabricMatch = {
  result: MatchResult;
  /** The advice the fabric fits best, or null when the pattern has none. */
  advice: FabricAdvice | null;
  reasons: Reason[];
};

/**
 * Whether a fabric fits a pattern: it must meet at least one of the
 * pattern's fabric recommendations, have the fabric needed for its width,
 * and the sizes and views selected. Color and print don't count (match rules).
 */
export function matchFabric(fabric: Fabric, needs: PatternNeeds, rules: MatchRules, lists: AdviceLists): FabricMatch {
  const fit = bestAdvice(fabric, adviceFor(needs.advice, needs.views), rules, lists);
  if (fit.result === "left_out") return fit;
  const amount = checkYardage(fabric, needs, { amount: rules.fabricAmount, width: rules.fabricWidth }, "fabric");
  const reasons = [...fit.reasons, ...amount];
  return { result: worst([fit.result, ...amount.map(resultOf)]), advice: fit.advice, reasons };
}

/** Advice for the chosen views, plus advice for every view. */
function adviceFor(advice: FabricAdvice[], views: readonly string[]): FabricAdvice[] {
  if (views.length === 0) return advice;
  return advice.filter((a) => !a.view || viewLabels(a.view).some((l) => views.includes(l)));
}

const rank: Record<MatchResult, number> = { match: 0, possible: 1, unclear: 2, left_out: 3 };

/** What the pattern suggests about the fabric itself, which a possible match needs one fit on. */
const fitTopics: readonly ReasonTopic[] = ["fabric_type", "fiber", "construction", "weight", "stretch"];

/** A possible match with nothing that fits, only blanks or things that can't be checked, is not enough to tell. */
function withFit(result: MatchResult, reasons: readonly Reason[]): MatchResult {
  if (result !== "possible") return result;
  return reasons.some((r) => r.status === "met" && fitTopics.includes(r.topic)) ? result : "unclear";
}

export function worst(results: MatchResult[]): MatchResult {
  return results.reduce((a, b) => (rank[b] > rank[a] ? b : a), "match");
}

export function resultOf(reason: Reason): MatchResult {
  if (reason.status === "met") return "match";
  return reason.status === "conflict" ? "left_out" : "possible";
}

/** The advice the fabric fits best: a match first, then the one with the fewest problems. */
function bestAdvice(fabric: Fabric, advice: FabricAdvice[], rules: MatchRules, lists: AdviceLists): FabricMatch {
  if (advice.length === 0) {
    return {
      result: "unclear",
      advice: null,
      reasons: [{ topic: "advice", status: "unsure", text: "The pattern has no fabric advice saved, so the fabric couldn't be checked." }],
    };
  }
  const checked = advice.map((a) => {
    const reasons = checkAdvice(fabric, a, rules, lists);
    const result = withFit(worst(reasons.map(resultOf)), reasons);
    const problems = reasons.filter((r) => r.status !== "met").length;
    return { result, advice: a, reasons, problems };
  });
  checked.sort((a, b) => rank[a.result] - rank[b.result] || a.problems - b.problems);
  const { result, advice: best, reasons } = checked[0];
  return { result, advice: best, reasons };
}

function checkAdvice(fabric: Fabric, advice: FabricAdvice, rules: MatchRules, lists: AdviceLists): Reason[] {
  const quoted = `“${advice.text}”`;
  if (!advice.understood && advice.unknownWords.length === 0) {
    return [{ topic: "advice", status: "unsure", text: `The pattern suggests ${quoted}, which the app couldn't check.` }];
  }
  const reasons: Reason[] = [];
  const shared = (topic: ReasonTopic, name: string, wanted: string[], have: string[], list: WordList, because = "") => {
    if (wanted.length === 0) return;
    const say = (vs: string[]) => vs.map((v) => labelOf(v, list)).join(", ");
    if (have.length === 0) {
      reasons.push({ topic, status: "blank", text: `${name} is blank. The pattern suggests ${say(wanted)}.` });
      return;
    }
    const both = have.filter((v) => wanted.includes(v));
    reasons.push(
      both.length > 0
        ? { topic, status: "met", text: `${name}: ${say(both)}${because}, as suggested.` }
        : { topic, status: "conflict", text: `${name} is ${say(have)}${because}. The pattern suggests ${say(wanted)}.` },
    );
  };
  // A fabric the lists don't have, such as tweed: a fabric of another type doesn't fit it; one with no type can't be checked.
  if (advice.unknownWords.length > 0) {
    const words = advice.unknownWords.join(", ");
    reasons.push(
      fabric.fabricTypes.length > 0
        ? {
            topic: "fabric_type",
            status: "conflict",
            text: `Fabric type is ${fabric.fabricTypes.map((v) => labelOf(v, lists.fabric_type)).join(", ")}. The pattern suggests ${quoted}.`,
          }
        : { topic: "fabric_type", status: "blank", text: `Fabric type is blank. The pattern suggests ${quoted} (${words}).` },
    );
  }
  // A word that's both a fiber and a fabric type, such as linen, is met by either.
  const twoWay = advice.fabricTypes.filter((t) => advice.fibers.includes(t));
  const asFiber = twoWay.filter((t) => fabric.fibers.includes(t));
  const asType = twoWay.filter((t) => fabric.fabricTypes.includes(t));
  shared("fabric_type", "Fabric type", advice.fabricTypes, [...new Set([...fabric.fabricTypes, ...asFiber])], lists.fabric_type);
  shared("fiber", "Fiber", advice.fibers, [...new Set([...fabric.fibers, ...asType])], lists.fiber);
  // A blank construction can be told from the fabric type, such as poplin being a woven (match rules).
  const implied = fabric.constructions.length > 0 ? [] : impliedConstructions(fabric.fabricTypes, rules);
  shared(
    "construction",
    "Construction",
    advice.constructions,
    fabric.constructions.length > 0 ? fabric.constructions : implied.map((i) => i.construction),
    lists.fabric_construction,
    implied.length > 0 ? `, since ${implied.map((i) => labelOf(i.fabricType, lists.fabric_type).toLowerCase()).join(" and ")} ${implied.length === 1 ? "is" : "are"}` : "",
  );

  if (advice.stretchPercent !== null) {
    const want = `${advice.stretchPercent}%`;
    if (fabric.stretchPercent === null) {
      reasons.push({ topic: "stretch", status: "blank", text: `Stretch is blank. The pattern needs ${want} stretch.` });
    } else if (fabric.stretchPercent >= advice.stretchPercent) {
      reasons.push({ topic: "stretch", status: "met", text: `Stretch: ${fabric.stretchPercent}%, at least the ${want} needed.` });
    } else {
      reasons.push({ topic: "stretch", status: "conflict", text: `Stretch is ${fabric.stretchPercent}%. The pattern needs ${want}.` });
    }
  }

  if (advice.weight) reasons.push(checkWeight(fabric.weight, advice.weight, rules, lists.fabric_weight));
  return reasons;
}

function checkWeight(have: Weight | null, want: Weight, rules: MatchRules, list: WordList): Reason {
  const say = (w: Weight) => ("label" in w ? labelOf(w.label, list).toLowerCase() : w.text);
  if (!have) return { topic: "weight", status: "blank", text: `Weight is blank. The pattern suggests ${say(want)}.` };
  if ("label" in have && "label" in want) {
    return have.label === want.label
      ? { topic: "weight", status: "met", text: `Weight: ${say(have)}, as suggested.` }
      : { topic: "weight", status: "conflict", text: `Weight is ${say(have)}. The pattern suggests ${say(want)}.` };
  }
  if ("label" in have || "label" in want) {
    // A label and a measured weight can't be compared (match rules).
    return {
      topic: "weight",
      status: "unsure",
      text: `Weight is ${say(have)}. The pattern suggests ${say(want)}. Check that they're alike.`,
    };
  }
  const c = compare(have, want, rules.fabricWeight);
  if (c.result === "meets") return { topic: "weight", status: "met", text: `Weight: ${say(have)}, close to the ${say(want)} suggested.` };
  if (c.result === "short" || c.result === "over") {
    const word = c.result === "short" ? "lighter" : "heavier";
    return { topic: "weight", status: "conflict", text: `Weight is ${say(have)}, ${word} than the ${say(want)} suggested.` };
  }
  return { topic: "weight", status: "unsure", text: `Weight is ${say(have)}. The pattern suggests ${say(want)}.` };
}

/** The construction each fabric type implies, from the rule set, such as woven for poplin. */
function impliedConstructions(fabricTypes: string[], rules: MatchRules): { fabricType: string; construction: string }[] {
  return fabricTypes.flatMap((t) => {
    const construction = Object.keys(rules.constructionByFabricType).find((c) => rules.constructionByFabricType[c].includes(t));
    return construction ? [{ fabricType: t, construction }] : [];
  });
}

function labelOf(value: string, list: WordList): string {
  return list.find((v) => v.value === value)?.label ?? value.replace(/_/g, " ");
}

// Rows for other materials, such as lining or interfacing, aren't the fabric being matched.
const otherMaterial = /lining|interfacing|interlining|underlining|contrast|trim|facing|binding|ribbing|fusible|elastic|tape|pocketing/i;
const interfacingMaterial = /interfacing|fusible/i;

/** One amount the pattern needs, with the sizes and view it's for. */
export type Need = { amount: Amount; view: string | null; nap: string | null; sizes: string[] };

/**
 * Whether the fabric or interfacing has enough: uses the chart's rows for it
 * at its width, the largest amount across the selected sizes, and, with no
 * size selected, the range across the chart (match rules).
 */
export function checkYardage(
  fabric: { yardage: Amount | null; width: Amount | null },
  needs: Pick<PatternNeeds, "yardage" | "sizeOrder" | "selection" | "views">,
  tolerances: { amount: Tolerance; width: Tolerance },
  material: "fabric" | "interfacing",
): Reason[] {
  const main = needs.yardage.filter((e) => (material === "fabric" ? !otherMaterial.test(e.material) : interfacingMaterial.test(e.material)));
  if (main.length === 0) {
    const what = material === "fabric" ? "the main fabric" : "interfacing";
    return [{ topic: "amount", status: "unsure", text: `The pattern has no yardage for ${what}, so the amount couldn't be checked.` }];
  }

  const reasons: Reason[] = [];
  let rows = main;
  const widths = uniqueWidths(main);
  if (widths.length > 0) {
    if (!fabric.width) {
      const listed = widths.map((w) => w.text).join(", ");
      return [{ topic: "width", status: "blank", text: `Width is blank, so the amount is unknown. The pattern lists ${listed}.` }];
    }
    const width = closestWidth(fabric.width, widths, tolerances.width);
    const have = fabric.width.text ?? sayAmount(fabric.width);
    if (!width) {
      const listed = widths.map((w) => w.text).join(", ");
      return [{ topic: "width", status: "unsure", text: `No yardage for a ${have} width, so the amount is unknown. The pattern lists ${listed}.` }];
    }
    reasons.push({ topic: "width", status: "met", text: `Width: ${have}, using the ${width.text} yardage.` });
    rows = main.filter((e) => !e.fabric_width || sameWidth(e.fabric_width, width));
  }

  const selected = needs.selection && needs.selection.all.some((s) => s.sizes.length > 0) ? needs.selection : null;
  const list = selected ? selectedNeeds(rows, selected, needs) : chartNeeds(rows, needs);
  if (list === "no_sizes") {
    reasons.push({ topic: "amount", status: "unsure", text: "The yardage chart has no amounts for the selected sizes." });
    return reasons;
  }
  reasons.push(compareNeeds(fabric.yardage, list, tolerances.amount, selected !== null));
  return reasons;
}

function uniqueWidths(entries: readonly YardageEntry[]): Amount[] {
  const found: Amount[] = [];
  for (const e of entries) {
    const w = e.fabric_width;
    if (w && w.unit && !found.some((f) => sameWidth(f, w))) found.push({ amount: w.amount, unit: w.unit, text: w.text });
  }
  return found;
}

function sameWidth(a: Amount, b: Amount): boolean {
  return a.amount === b.amount && a.unit === b.unit;
}

/** The chart width the fabric's width is within tolerance of, the closest when there are two. */
function closestWidth(have: Amount, widths: Amount[], tolerance: Tolerance): Amount | null {
  let best: { w: Amount; d: number } | null = null;
  for (const w of widths) {
    if (compare(have, w, tolerance).result !== "meets") continue;
    const d = Math.abs((convert(have.amount, have.unit!, w.unit!) ?? Infinity) - w.amount);
    if (!best || d < best.d) best = { w, d };
  }
  return best?.w ?? null;
}

function entryAmount(e: YardageEntry): Amount {
  const unit = e.unit && Object.hasOwn(units, e.unit) ? (e.unit as UnitCode) : null;
  return { amount: e.amount, unit, text: e.original_text };
}

/** For the selected sizes: one need per row, the largest amount among them. */
type ChartNeeds = Pick<PatternNeeds, "sizeOrder" | "views">;

function selectedNeeds(rows: readonly YardageEntry[], selection: Selection, needs: ChartNeeds): Need[] | "no_sizes" {
  const order = [...needs.sizeOrder];
  const sizesOf = (e: YardageEntry) => groupSizes(e.size, order) ?? [e.size];
  const result = yardageFor(rows, selection, needs.views, order);
  const list: Need[] = [];
  for (const row of result.rows) {
    const entries = row.amounts.map((a) =>
      rows.find(
        (e) =>
          e.view === row.view &&
          e.material === row.material &&
          e.nap === row.nap &&
          (e.size_range || null) === row.range &&
          (e.fabric_width?.text ?? null) === row.width &&
          sizesOf(e).includes(a.sizes[0]),
      ),
    );
    const found = entries.filter((e): e is YardageEntry => e !== undefined);
    if (found.length === 0) continue;
    const sizes = row.amounts.flatMap((a) => a.sizes);
    list.push({ amount: largest(found.map(entryAmount)), view: row.view, nap: row.nap, sizes });
  }
  return list.length > 0 ? list : "no_sizes";
}

/** The largest amount, or the first with no unit, which then can't be compared (UNIT-5). */
function largest(amounts: Amount[]): Amount {
  let best = amounts[0];
  for (const a of amounts) {
    if (!a.unit) return a;
    if (!best.unit) return best;
    const inBest = convert(a.amount, a.unit, best.unit);
    if (inBest !== null && inBest > best.amount) best = a;
  }
  return best;
}

/** With no size selected: every entry for the chosen views, each its own need. */
function chartNeeds(rows: readonly YardageEntry[], needs: ChartNeeds): Need[] {
  const order = [...needs.sizeOrder];
  return rows
    .filter((e) => needs.views.length === 0 || !e.view || viewLabels(e.view).some((l) => needs.views.includes(l)))
    .map((e) => ({ amount: entryAmount(e), view: e.view, nap: e.nap, sizes: groupSizes(e.size, order) ?? [e.size] }));
}

/**
 * Compares the fabric's amount with every need. All met is a match; some
 * met, or none, is a possible match that says what it covers or how much
 * more is needed, in the pattern's unit.
 */
export function compareNeeds(have: Amount | null, list: Need[], tolerance: Tolerance, selected: boolean): Reason {
  const sayHave = have ? (have.text ?? sayAmount(have)) : "";
  if (!have) {
    const range = rangeText(list);
    return { topic: "amount", status: "blank", text: `Amount is blank. The pattern needs ${range}.` };
  }
  const checked = list.map((n) => ({ need: n, c: compare(have, n.amount, tolerance) }));
  const noUnit = checked.filter((x) => x.c.result === "no_unit" || x.c.result === "different_kinds" || x.c.result === "missing");
  if (noUnit.length > 0) {
    const what = noUnit.some((x) => x.c.result === "no_unit" && x.c.noUnit.includes("have")) ? `${sayHave} has no unit` : `the pattern's ${noUnit[0].need.amount.text} has no unit`;
    return { topic: "amount", status: "unsure", text: `Amount can't be compared: ${what}.` };
  }
  const met = checked.filter((x) => x.c.result === "meets");
  if (met.length === checked.length) {
    const need = largest(list.map((n) => n.amount));
    const sizes = selected ? sizesText(list) : "";
    return { topic: "amount", status: "met", text: `Amount: ${sayHave}, enough for the ${need.text}${sizes} needed.` };
  }
  if (met.length > 0) {
    const all = checked.map((x) => x.need);
    const covered = needsLabel(met.map((x) => x.need), all);
    const notCovered = needsLabel(checked.filter((x) => x.c.result !== "meets").map((x) => x.need), all);
    return { topic: "amount", status: "short", text: `Amount: ${sayHave} is enough for ${covered}, not for ${notCovered}.` };
  }
  const least = checked.reduce((a, b) => (shortBy(b.c) < shortBy(a.c) ? b : a));
  const by = least.c.result === "short" ? least.c.by : null;
  const more = by ? `${sayAmount(by)} more` : "more";
  return { topic: "amount", status: "short", text: `Amount: ${sayHave}. The pattern needs ${least.need.amount.text}${selected ? sizesText([least.need]) : ""}, ${more}.` };
}

function shortBy(c: Comparison): number {
  if (c.result !== "short" || !c.by.unit) return Infinity;
  return convert(c.by.amount, c.by.unit, "mm") ?? Infinity;
}

/**
 * Needs in few words: by view and nap, with runs of sizes next to each
 * other on the chart as a range, such as "view A, sizes 6 to 14".
 */
function needsLabel(needs: Need[], all: Need[]): string {
  const key = (n: Need) => `${n.view ?? ""}|${n.nap ?? ""}`;
  const keys = [...new Set(needs.map(key))];
  return keys
    .map((k) => {
      const these = needs.filter((n) => key(n) === k);
      const inGroup = all.filter((n) => key(n) === k);
      if (these.some((n) => n.sizes.length === 0)) return these.map(needLabel).join("; ");
      const runs: Need[][] = [];
      for (const n of these) {
        const last = runs.at(-1);
        if (last && inGroup.indexOf(n) === inGroup.indexOf(last[last.length - 1]) + 1) last.push(n);
        else runs.push([n]);
      }
      const sizes = runs.map((run) => {
        const first = run[0].sizes[0];
        const end = run[run.length - 1].sizes.at(-1)!;
        return run.length > 2 || (run.length === 2 && run[0].sizes.length + run[1].sizes.length > 2) ? `${first} to ${end}` : run.flatMap((n) => n.sizes).join(", ");
      });
      const count = these.flatMap((n) => n.sizes).length;
      const parts = [these[0].view ? `view ${these[0].view}` : null, `${count === 1 ? "size" : "sizes"} ${sizes.join(", ")}`, these[0].nap];
      return parts.filter(Boolean).join(", ");
    })
    .join("; ");
}

function needLabel(n: Need): string {
  const parts = [n.view ? `view ${n.view}` : null, n.sizes.length > 0 ? `size ${n.sizes.join(", ")}` : null, n.nap].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : (n.amount.text ?? sayAmount(n.amount));
}

function sizesText(list: Need[]): string {
  const sizes = [...new Set(list.flatMap((n) => n.sizes))];
  return sizes.length > 0 ? ` (size ${sizes.join(", ")})` : "";
}

function rangeText(list: Need[]): string {
  const texts = [...new Set(list.map((n) => n.amount.text ?? sayAmount(n.amount)))];
  if (texts.length === 1) return texts[0];
  const withUnits = list.filter((n) => n.amount.unit);
  if (withUnits.length !== list.length) return texts.join(", ");
  const small = withUnits.reduce((a, b) => (toMm(b.amount) < toMm(a.amount) ? b : a));
  const big = withUnits.reduce((a, b) => (toMm(b.amount) > toMm(a.amount) ? b : a));
  return `${small.amount.text} to ${big.amount.text}`;
}

function toMm(a: Amount): number {
  return a.unit ? (convert(a.amount, a.unit, "mm") ?? 0) : 0;
}

/** An amount in plain words, rounded to two places, such as "0.17 m". */
export function sayAmount(a: Amount): string {
  const n = Math.round(a.amount * 100) / 100;
  return a.unit ? `${n} ${units[a.unit].label}` : String(n);
}
