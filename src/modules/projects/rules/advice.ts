import { parseMeasurement, type Measurement } from "@/core/units/parse";
import { units, type UnitCode } from "@/core/units/units";

/**
 * Reads a pattern's fabric advice and notions from the sleeve's wording, such
 * as "Wool crepe, gabardine; knits with 25% stretch" or "22 in zipper, six
 * 5/8 in buttons", for matching (MATCH-1, MATCH-3; decision 0021).
 *
 * Rules, not AI: it finds the words of the app's lists, with their other
 * names, and amounts with units. Wording it can't place is kept, so the
 * match can say what it couldn't check. Nothing here changes what's saved.
 */

/** A list's values: the value, its label, and other names for it. */
export type WordList = readonly { value: string; label: string; aliases?: readonly string[] }[];

/** The lists the fabric advice is read with, from the sewing collection type. */
export type AdviceLists = {
  fiber: WordList;
  fabric_construction: WordList;
  fabric_type: WordList;
  fabric_weight: WordList;
};

/** A fabric's weight: a label from the list, such as medium, or an amount in oz or gsm. */
export type Weight = { label: string } | { amount: number; unit: UnitCode; text: string };

/**
 * One fabric the pattern suggests. A note listing several, such as "Wool
 * crepe, gabardine", gives one for each, and a fabric fits when it meets
 * any of them. Within one, every value found must be met, and for lists,
 * one shared value is enough (match rules).
 */
export type FabricAdvice = {
  /** The view it's for, as saved, or null for every view. */
  view: string | null;
  /** The words this was read from, such as "wool crepe". */
  text: string;
  fibers: string[];
  constructions: string[];
  fabricTypes: string[];
  /** The least stretch, in percent, such as 25 for "25% stretch". */
  stretchPercent: number | null;
  weight: Weight | null;
  /** Whether anything was found to check a fabric against. */
  understood: boolean;
  /**
   * Words that seem to name a fabric the lists don't have, such as "tweed",
   * so the match can say it couldn't check them rather than skip them.
   */
  unknownWords: string[];
};

// Words that describe or join fabric advice rather than name a fabric.
const filler = new Set(
  (
    "a an and or of in on the to for with from by as at is are be use used using such like similar other others also only " +
    "best results result suggested suggest recommended recommend fabric fabrics material materials type types weight weights " +
    "stretch stretchy across grain crosswise lengthwise width length way two four all any most more less some very " +
    "soft stable drapey drape firm crisp sheer fine smooth light medium heavy moderate mid lightweight midweight heavyweight " +
    "blend blends view views garment garments yd yds in inch inches cm mm oz gsm " +
    "something anything good suitable choice choices see back envelope pattern patterns note notes not without nap " +
    "please ideal ideally preferably either both each one them this that these those will can should"
  ).split(" "),
);

/** Words in the text that aren't list values, amounts, or filler: possibly a fabric the lists don't have. */
function unknownIn(text: string, lists: AdviceLists): string[] {
  let rest = ` ${text.toLowerCase().replace(withUnit, " ").replace(/\d+(?:\.\d+)?\s*%/g, " ")} `;
  for (const list of [lists.fabric_type, lists.fiber, lists.fabric_construction, lists.fabric_weight]) {
    const names = list
      .flatMap((v) => [v.label, ...(v.aliases ?? [])].map((n) => n.toLowerCase()))
      .filter((n) => n.trim() !== "")
      .sort((a, b) => b.length - a.length);
    for (const name of names) {
      rest = rest.replace(new RegExp(`(?<![a-z])${escape(name).replace(/[\s-]+/g, "[\\s-]+")}(?:e?s)?(?![a-z])`, "g"), " ");
    }
  }
  const words = rest.split(/[^a-z]+/).filter((w) => w.length >= 3 && !filler.has(w) && !filler.has(w.replace(/e?s$/, "")));
  return [...new Set(words)];
}

const fractionChars = "½⅓⅔¼¾⅛⅜⅝⅞";
const amount = `(?:\\d+(?:[ -]\\d+\\s*/\\s*\\d+)|\\d+\\s*/\\s*\\d+|\\d*\\.\\d+|\\d+\\s*[${fractionChars}]|[${fractionChars}]|\\d+)`;
const spellings = (Object.keys(units) as UnitCode[])
  .flatMap((u) => units[u].spellings as readonly string[])
  .sort((a, b) => b.length - a.length)
  .map((s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));
const withUnit = new RegExp(`(${amount})\\s*(${spellings.join("|")})(?![a-z])`, "gi");

/** Every amount with a unit in the text, in order, such as "5/8 in" and "15 mm". */
export function findMeasurements(text: string): Measurement[] {
  const found: Measurement[] = [];
  for (const m of text.matchAll(withUnit)) {
    const parsed = parseMeasurement(`${m[1].trim()} ${m[2]}`);
    if (parsed.ok && parsed.value && parsed.value.unit) found.push({ ...parsed.value, text: m[0].trim() });
  }
  return found;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The list values named in the text, by label or other name, longest first so "double gauze" isn't also "gauze". Plurals count. */
export function findWords(text: string, list: WordList): string[] {
  const names = list
    .flatMap((v) => [v.label, ...(v.aliases ?? [])].map((name) => ({ value: v.value, name: name.toLowerCase() })))
    .filter((n) => n.name.trim() !== "")
    .sort((a, b) => b.name.length - a.name.length);
  let rest = ` ${text.toLowerCase()} `;
  const found: string[] = [];
  for (const { value, name } of names) {
    const pattern = new RegExp(`(?<![a-z])${escape(name).replace(/[\s-]+/g, "[\\s-]+")}(?:e?s)?(?![a-z])`, "g");
    if (!pattern.test(rest)) continue;
    if (!found.includes(value)) found.push(value);
    rest = rest.replace(pattern, " ");
  }
  return found;
}

// "Lightweight", "light-weight", "mid-weight", "medium to heavy weight".
const weightWords: Record<string, string[]> = {
  light: ["lightweight", "light-weight", "light weight", "light"],
  medium: ["mid-weight", "midweight", "mid weight", "medium-weight", "medium weight", "medium"],
  heavy: ["heavyweight", "heavy-weight", "heavy weight", "heavy"],
};

function findWeight(text: string, list: WordList): Weight | null {
  const measured = findMeasurements(text).find((m) => m.unit === "oz" || m.unit === "gsm");
  if (measured) return { amount: measured.amount, unit: measured.unit as UnitCode, text: measured.text };
  const lower = text.toLowerCase();
  for (const v of list) {
    const words = [...(weightWords[v.value] ?? []), v.label.toLowerCase(), ...(v.aliases ?? []).map((a) => a.toLowerCase())];
    // "Medium" alone counts only next to "weight", so "medium" in another sense isn't read as a weight.
    const named = words.some((w) =>
      w === v.label.toLowerCase() || w === v.value
        ? new RegExp(`(?<![a-z])${escape(w)}(?:\\s*(?:to|-|or)\\s*\\w+)?[\\s-]*weight`).test(lower)
        : new RegExp(`(?<![a-z])${escape(w)}(?![a-z])`).test(lower),
    );
    if (named) return { label: v.value };
  }
  return null;
}

function findStretch(text: string): number | null {
  const lower = text.toLowerCase();
  const m =
    /(\d+(?:\.\d+)?)\s*%\s*(?:[a-z-]*\s+){0,3}?(?:stretch|width|length|crosswise)/.exec(lower) ??
    /stretch[^%\d]{0,20}(\d+(?:\.\d+)?)\s*%/.exec(lower);
  return m ? Number(m[1]) : null;
}

/** Splits a note into the fabrics it suggests: by commas, semicolons, slashes, and "or". */
function alternatives(note: string): string[] {
  return note
    .replace(/^\s*(?:suggested|recommended)?\s*fabrics?\s*:\s*/i, "")
    .split(/\s*(?:[,;/]|\bor\b|\band\b)\s*/i)
    .map((part) => part.replace(/^(?:also|such as|e\.g\.)\s+/i, "").trim())
    .filter((part) => part !== "");
}

/**
 * Reads one saved fabric recommendation, such as `{view: "A", note: "Wool
 * crepe, gabardine, knits with 25% stretch"}`, into the fabrics it
 * suggests. A stretch or weight said once, such as "lightweight wovens:
 * lawn, voile", applies to every fabric in the note.
 */
export function readFabricAdvice(recommendation: { view: string | null; note: string }, lists: AdviceLists): FabricAdvice[] {
  // Only the main fabric is matched for now: lining, underlining, and
  // interlining suggestions are left out (product owner, 2026-12-15).
  const full = recommendation.note.trim();
  const lining = full.search(/\b(?:under|inter)?linings?\s*:/i);
  const note = (lining >= 0 ? full.slice(0, lining) : full).replace(/[\s.;,]+$/, "");
  if (note === "") return [];
  const sharedStretch = findStretch(note);
  const sharedWeight = findWeight(note, lists.fabric_weight);
  const sharedConstruction = findWords(note.split(/[:(]/)[0] ?? "", lists.fabric_construction);
  const parts = alternatives(note);

  const read = parts.map((text): FabricAdvice => {
    const fabricTypes = findWords(text, lists.fabric_type);
    const fibers = findWords(text, lists.fiber);
    const own = findWords(text, lists.fabric_construction);
    const constructions = own.length > 0 ? own : parts.length > 1 ? sharedConstruction : [];
    const stretchPercent = findStretch(text) ?? sharedStretch;
    const weight = findWeight(text, lists.fabric_weight) ?? sharedWeight;
    // Only what this part says itself counts, so filler such as "For best results" isn't read as a fabric.
    const understood = fabricTypes.length + fibers.length + own.length > 0 || findStretch(text) !== null || findWeight(text, lists.fabric_weight) !== null;
    const unknownWords = fabricTypes.length === 0 ? unknownIn(text, lists) : [];
    return { view: recommendation.view, text, fibers, constructions, fabricTypes, stretchPercent, weight, understood, unknownWords };
  });
  // A part with nothing in it, such as "blends", doesn't make a fabric of its own when others were read.
  const useful = read.filter((a) => a.understood || a.unknownWords.length > 0);
  return useful.length > 0 ? useful : read.slice(0, 1);
}

/** What kind of notion a line names. */
export type NotionKind = "zipper" | "buttons" | "elastic" | "interfacing" | "thread" | "hook_and_eye" | "other";

/** One notion the pattern needs, such as a 22 in zipper or six 5/8 in buttons. */
export type NotionNeed = {
  view: string | null;
  /** The words this was read from, such as "six 5/8 in buttons". */
  text: string;
  kind: NotionKind;
  /** How many, such as 6 for "six buttons". Null when not given. */
  quantity: number | null;
  /** Amounts with units, in order: a zipper's length, a button's size, or elastic's width and length. */
  measurements: Measurement[];
};

const numberWords: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const kinds: [NotionKind, RegExp][] = [
  ["zipper", /\bzip(?:per)?s?\b/i],
  ["buttons", /\bbuttons?\b/i],
  ["elastic", /\belastic\b/i],
  ["interfacing", /\binterfacing\b/i],
  ["thread", /\bthreads?\b/i],
  ["hook_and_eye", /\bhooks?[\s-]*(?:and|&)[\s-]*eyes?\b/i],
];

function quantityOf(text: string): number | null {
  const lower = text.toLowerCase();
  const word = /(?<![a-z])(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?![a-z])/.exec(lower);
  if (word) return numberWords[word[1]];
  // A bare count, such as "6 buttons" or "(6)", that isn't part of an amount with a unit.
  const counted = /(?:^|\(|\s)(\d+)\s*(?:x\s*)?(?=[a-z(]|$)/i.exec(text.replace(withUnit, " "));
  return counted ? Number(counted[1]) : null;
}

/**
 * Reads one saved notions line, such as `{view: null, note: "22 in zipper,
 * six 5/8 in buttons, thread"}`, into the notions it names.
 */
export function readNotions(line: { view: string | null; note: string }): NotionNeed[] {
  const note = line.note.replace(/^\s*notions?\s*:\s*/i, "");
  return note
    .split(/\s*(?:[;,]|\band\b(?![\s-]*eyes?\b))\s*/i)
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map((text): NotionNeed => {
      const kind = kinds.find(([, pattern]) => pattern.test(text))?.[0] ?? "other";
      return { view: line.view, text, kind, quantity: quantityOf(text), measurements: findMeasurements(text) };
    });
}
