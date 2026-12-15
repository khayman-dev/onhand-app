import type { Measurement } from "@/core/units/parse";
import type { NotionKind, NotionNeed } from "./advice";
import { compare, outcome, type Amount } from "./compare";
import { unitKind } from "./convert";
import { amountFrom, checkYardage, compareNeeds, resultOf, sayAmount, worst, type MatchResult, type MatchRules, type PatternNeeds, type Reason } from "./match";
import { viewLabels } from "./yardage";

/**
 * Whether stash notions fit what a pattern's notions line asks for (MATCH-3,
 * MATCH-5), with the match rules in requirements Section 7B: zipper length
 * equal or longer, button diameter within 1 mm, and interfacing amount
 * equal or more, from the sewing match rule set. Saved values are only read
 * (UNIT-4), and a value with no unit can't be compared (UNIT-5).
 */

/** A stash notion: its item type, such as zipper or buttons, its name, and its attributes. */
export type NotionItem = {
  id: string;
  type: string;
  name: string;
  attributes: Record<string, unknown>;
};

export type NotionMatch = { item: NotionItem; result: MatchResult; reasons: Reason[] };

/** One notion the pattern needs, with the stash notions of its kind: matches first, then possible matches, then those left out. */
export type NotionResults = { need: NotionNeed; matches: NotionMatch[] };

/**
 * Matches each of the pattern's notions, for the chosen views, against the
 * stash notions. `chart` is the pattern's yardage chart and size selection,
 * used for interfacing when the notions line gives no amount.
 */
export function matchNotions(
  needs: readonly NotionNeed[],
  items: readonly NotionItem[],
  chart: Pick<PatternNeeds, "yardage" | "sizeOrder" | "selection" | "views">,
  rules: MatchRules,
): NotionResults[] {
  const views = chart.views;
  return needs
    .filter((n) => views.length === 0 || !n.view || viewLabels(n.view).some((l) => views.includes(l)))
    .map((need) => {
      const matches = items
        .map((item) => matchNotion(need, item, chart, rules))
        .filter((m): m is NotionMatch => m !== null)
        .sort((a, b) => rank[a.result] - rank[b.result]);
      return { need, matches };
    });
}

const rank: Record<MatchResult, number> = { match: 0, possible: 1, unclear: 2, left_out: 3 };

/** The item types and, for other notions, the notion type, that each kind of need is met by. */
const kindOf: Record<NotionKind, { type: string; notionType?: string; name: string }> = {
  zipper: { type: "zipper", name: "A zipper" },
  buttons: { type: "buttons", name: "Buttons" },
  interfacing: { type: "interfacing", name: "Interfacing" },
  thread: { type: "thread", name: "Thread" },
  elastic: { type: "other_notion", notionType: "elastic", name: "Elastic" },
  hook_and_eye: { type: "other_notion", notionType: "hook_and_eye", name: "Hooks and eyes" },
  other: { type: "other_notion", notionType: "other", name: "Another notion" },
};

/** One stash notion against one need. Null when it's a different kind of notion. */
export function matchNotion(
  need: NotionNeed,
  item: NotionItem,
  chart: Pick<PatternNeeds, "yardage" | "sizeOrder" | "selection" | "views">,
  rules: MatchRules,
): NotionMatch | null {
  const kind = kindOf[need.kind];
  if (item.type !== kind.type) return null;
  const notionType = typeof item.attributes.notion_type === "string" ? item.attributes.notion_type : null;
  if (kind.notionType && kind.notionType !== "other" && notionType !== kind.notionType) return null;

  const reasons: Reason[] = [];
  if (need.kind === "other") {
    // Wording the app can't place: offered only when the item's name shares a word with it, to check by eye.
    if (notionType && notionType !== "other") return null;
    if (!sharesWord(need.text, item.name)) return null;
    reasons.push({ topic: "notion", status: "unsure", text: `The pattern needs “${need.text}”. Check that this one will do.` });
    return done(item, reasons);
  }
  reasons.push({ topic: "notion", status: "met", text: `${kind.name}, as the pattern needs.` });

  switch (need.kind) {
    case "zipper":
      reasons.push(...checkZipper(need, item, rules));
      break;
    case "buttons":
      reasons.push(...checkButtons(need, item, rules));
      break;
    case "interfacing":
      reasons.push(...checkInterfacing(need, item, chart, rules));
      break;
    case "elastic":
    case "hook_and_eye":
      reasons.push(...checkOther(need, item));
      break;
    case "thread":
      break;
  }
  return done(item, reasons);
}

function done(item: NotionItem, reasons: Reason[]): NotionMatch {
  return { item, result: worst(reasons.map(resultOf)), reasons };
}

const lengthUnits = (m: Measurement) => m.unit !== null && unitKind(m.unit) === "length";
const say = (a: Amount) => a.text ?? sayAmount(a);
const words = (value: string) => value.replace(/_/g, " ");

function checkZipper(need: NotionNeed, item: NotionItem, rules: MatchRules): Reason[] {
  const reasons: Reason[] = [];
  // "Invisible zipper" and "separating zipper" ask for a type; a plain "zipper" doesn't.
  const lower = need.text.toLowerCase();
  const wanted = /invisible/.test(lower) ? "invisible" : /separating|jacket/.test(lower) ? "jacket" : null;
  if (wanted) {
    const have = typeof item.attributes.zipper_type === "string" ? item.attributes.zipper_type : null;
    const name = wanted === "jacket" ? "a separating (jacket)" : "an invisible";
    if (!have) reasons.push({ topic: "zipper_type", status: "blank", text: `Zipper type is blank. The pattern needs ${name} zipper.` });
    else if (have === wanted) reasons.push({ topic: "zipper_type", status: "met", text: `Zipper type: ${words(have)}, as needed.` });
    else reasons.push({ topic: "zipper_type", status: "conflict", text: `Zipper type is ${words(have)}. The pattern needs ${name} zipper.` });
  }

  const length = need.measurements.find(lengthUnits);
  if (length) {
    const have = amountFrom(item.attributes.length);
    const c = compare(have, length, rules.zipperLength);
    if (!have) reasons.push({ topic: "length", status: "blank", text: `Length is blank. The pattern needs ${length.text}.` });
    else if (c.result === "meets") reasons.push({ topic: "length", status: "met", text: `Length: ${say(have)}, at least the ${length.text} needed.` });
    else if (c.result === "short") reasons.push({ topic: "length", status: "conflict", text: `Length is ${say(have)}, shorter than the ${length.text} needed.` });
    else reasons.push({ topic: "length", status: "unsure", text: `Length ${say(have)} can't be compared with the ${length.text} needed.` });
  }
  return reasons;
}

function checkButtons(need: NotionNeed, item: NotionItem, rules: MatchRules): Reason[] {
  const reasons: Reason[] = [];
  const size = need.measurements.find(lengthUnits);
  if (size) {
    const have = amountFrom(item.attributes.diameter);
    const c = compare(have, size, rules.buttonDiameter);
    if (!have) reasons.push({ topic: "diameter", status: "blank", text: `Diameter is blank. The pattern needs ${size.text}.` });
    else if (c.result === "meets") reasons.push({ topic: "diameter", status: "met", text: `Diameter: ${say(have)}, as needed (${size.text}).` });
    else if (outcome(c) === "no") {
      const word = c.result === "short" ? "smaller" : "larger";
      reasons.push({ topic: "diameter", status: "conflict", text: `Diameter is ${say(have)}, ${word} than the ${size.text} needed.` });
    } else reasons.push({ topic: "diameter", status: "unsure", text: `Diameter ${say(have)} can't be compared with the ${size.text} needed.` });
  }
  if (need.quantity !== null) {
    const have = typeof item.attributes.quantity === "number" ? item.attributes.quantity : null;
    reasons.push(checkCount(need.quantity, have));
  }
  return reasons;
}

/** A count: blank or short is a possible match, saying how many more (match rules). */
function checkCount(need: number, have: number | null): Reason {
  if (have === null) return { topic: "quantity", status: "blank", text: `Quantity is blank. The pattern needs ${need}.` };
  if (have >= need) return { topic: "quantity", status: "met", text: `Quantity: ${have}, enough for the ${need} needed.` };
  return { topic: "quantity", status: "short", text: `Quantity: ${have}. The pattern needs ${need}, ${need - have} more.` };
}

function checkInterfacing(
  need: NotionNeed,
  item: NotionItem,
  chart: Pick<PatternNeeds, "yardage" | "sizeOrder" | "selection" | "views">,
  rules: MatchRules,
): Reason[] {
  const reasons: Reason[] = [];
  const lower = need.text.toLowerCase();

  const application = /fusible|iron[\s-]?on/.test(lower) ? "fusible" : /sew[\s-]?in/.test(lower) ? "sew_in" : null;
  if (application) {
    const have = typeof item.attributes.application === "string" ? item.attributes.application : null;
    const name = application === "fusible" ? "fusible" : "sew-in";
    if (!have) reasons.push({ topic: "application", status: "blank", text: `Fusible or sew-in is blank. The pattern needs ${name}.` });
    else if (have === application) reasons.push({ topic: "application", status: "met", text: `${name[0].toUpperCase()}${name.slice(1)}, as needed.` });
    else reasons.push({ topic: "application", status: "conflict", text: `This is ${words(have).replace("sew in", "sew-in")}. The pattern needs ${name}.` });
  }

  const weight = /light[\s-]?weight|\blight\b/.test(lower) ? "light" : /mid[\s-]?weight|medium/.test(lower) ? "medium" : /heavy/.test(lower) ? "heavy" : null;
  if (weight) {
    const have = typeof item.attributes.weight === "string" ? item.attributes.weight : null;
    if (!have) reasons.push({ topic: "weight", status: "blank", text: `Weight is blank. The pattern needs ${weight}weight.` });
    else if (have === weight) reasons.push({ topic: "weight", status: "met", text: `Weight: ${weight}, as needed.` });
    else if (have === "other") reasons.push({ topic: "weight", status: "unsure", text: `Weight is other. The pattern needs ${weight}weight.` });
    else reasons.push({ topic: "weight", status: "conflict", text: `Weight is ${have}. The pattern needs ${weight}weight.` });
  }

  const interfacing = { yardage: amountFrom(item.attributes.yardage), width: amountFrom(item.attributes.width) };
  // An amount on the notions line, such as "1 yd interfacing", counts. Otherwise the yardage chart's interfacing rows do.
  const amount = need.measurements.find((m) => m.unit === "yd" || m.unit === "m");
  if (amount) {
    reasons.push(compareNeeds(interfacing.yardage, [{ amount, view: need.view, nap: null, sizes: [] }], rules.interfacingAmount, false));
  } else {
    reasons.push(...checkYardage(interfacing, chart, { amount: rules.interfacingAmount, width: rules.interfacingWidth }, "interfacing"));
  }
  return reasons;
}

/** Elastic and hooks and eyes: the count is checked; sizes are shown to check by eye, with no tolerance in the rules. */
function checkOther(need: NotionNeed, item: NotionItem): Reason[] {
  const reasons: Reason[] = [];
  if (need.quantity !== null && need.kind === "hook_and_eye") {
    const q = amountFrom(item.attributes.quantity);
    reasons.push(checkCount(need.quantity, q && q.unit === null ? q.amount : null));
  }
  if (need.measurements.length > 0) {
    const wanted = need.measurements.map((m) => m.text).join(", ");
    const stored = [item.attributes.measurements, item.attributes.quantity]
      .flatMap((v) => (Array.isArray(v) ? v : [v]))
      .map(amountFrom)
      .filter((a): a is Amount => a !== null && a.unit !== null)
      .map(say);
    reasons.push(
      stored.length === 0
        ? { topic: "size", status: "blank", text: `Size is blank. The pattern needs ${wanted}.` }
        : { topic: "size", status: "unsure", text: `This one is ${stored.join(", ")}. The pattern needs ${wanted}. Check that it will do.` },
    );
  }
  return reasons;
}

// Words too common to tie a notion to an item, such as "of" or "for".
const common = new Set(["and", "the", "for", "with", "each", "pair", "pairs", "piece", "pieces", "small", "large", "optional"]);

function sharesWord(need: string, name: string): boolean {
  const split = (s: string) =>
    s
      .toLowerCase()
      .split(/[^a-z]+/)
      .map((w) => w.replace(/e?s$/, ""))
      .filter((w) => w.length >= 3 && !common.has(w));
  const have = new Set(split(name));
  return split(need).some((w) => have.has(w));
}
