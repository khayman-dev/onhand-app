import type { AttributeDefinition, Lists } from "@/core/attributes/types";
import type { AttributeForm, Attributes, FormValue } from "@/core/attributes/values";
import { startPhotoReview } from "@/core/voice/review";
import { chartAttributes } from "./patternRead";
import type { PatternRead } from "./readPattern";
import type { ChartKey } from "./spotCheck";

/**
 * Reading a saved pattern's photos again, after a photo is added on its edit
 * screen (CAP-12, decision 0023). What's saved comes first: details the
 * pattern already has stay, blank ones are filled in from the read, and
 * details the read gives differently are shown side by side for the user to
 * choose. Charts and lists the pattern doesn't have yet are added; saved ones
 * stay as they are. Nothing is saved until the user taps Save, and added
 * charts are saved marked "not checked yet", for the spot check on the item
 * screen (decision 0014). Pure functions, so the screen only shows the state.
 */

/** A detail the saved pattern and the new read give differently. */
export type RereadConflict = {
  key: string;
  label: string;
  saved: string;
  read: string;
  savedValue: FormValue;
  readValue: FormValue;
};

export type RereadChoice = "saved" | "read";

export type Reread = {
  /** The edit form's details, with blanks filled in from the read. */
  values: AttributeForm;
  /** Details filled in, by key. */
  filled: string[];
  conflicts: RereadConflict[];
  /** The read's notes, when the pattern has none. Null otherwise. */
  notes: string | null;
  /** Charts and lists to add on Save, as pattern attributes. */
  added: Attributes;
  addedCharts: ChartKey[];
  /** The edit form's lists, with any values the read's labels need. */
  lists: Lists;
};

const chartKeys: ChartKey[] = ["yardage_chart", "body_measurement_chart", "finished_measurements"];

const blank = (value: FormValue | undefined) =>
  value === undefined || (Array.isArray(value) ? value.length === 0 : value.trim() === "");

/** A form value in words: list values by their labels, several joined with commas. */
function shown(def: AttributeDefinition | undefined, lists: Lists, value: FormValue): string {
  const labels = def?.listKey ? (lists[def.listKey] ?? []) : [];
  const one = (v: string) => labels.find((l) => l.value === v)?.label ?? v;
  return (Array.isArray(value) ? value.map(one).join(", ") : one(value)).trim();
}

/** Whether the saved pattern has this chart or list, with entries. */
function hasSaved(saved: Attributes, key: string): boolean {
  const value = saved[key];
  if (Array.isArray(value)) return value.length > 0;
  const entries = (value as { entries?: unknown } | undefined)?.entries;
  return Array.isArray(entries) && entries.length > 0;
}

/** Both lists, with the read's values added where the form's lists don't have them. */
function mergeLists(ours: Lists, theirs: Lists): Lists {
  const merged: Lists = { ...ours };
  for (const [key, values] of Object.entries(theirs)) {
    const list = merged[key] ?? [];
    merged[key] = [...list, ...values.filter((v) => !list.some((l) => l.value === v.value))];
  }
  return merged;
}

/**
 * The new read, set against the pattern as it is on the edit screen.
 * `form` is the edit form's details now, `definitions` the ones it shows,
 * `saved` the pattern's attributes as saved, and `notes` its notes now.
 */
export function combineReread(
  read: PatternRead,
  form: AttributeForm,
  definitions: AttributeDefinition[],
  lists: Lists,
  saved: Attributes,
  notes: string,
): Reread {
  const review = startPhotoReview(read);
  const allLists = mergeLists(lists, read.lists);

  const values: AttributeForm = { ...form };
  const filled: string[] = [];
  const conflicts: RereadConflict[] = [];
  for (const key of review.keys) {
    const def = definitions.find((d) => d.key === key);
    if (!def) continue; // Not a detail the edit form shows.
    const theirs = review.values[key];
    if (blank(theirs)) continue;
    const ours = form[key];
    if (blank(ours)) {
      values[key] = theirs;
      filled.push(key);
      continue;
    }
    const savedText = shown(def, allLists, ours);
    const readText = shown(def, allLists, theirs);
    if (savedText.toLowerCase() !== readText.toLowerCase()) {
      conflicts.push({ key, label: def.label, saved: savedText, read: readText, savedValue: ours, readValue: theirs });
    }
  }

  const readCharts = chartAttributes(read.proposal.charts, "not_checked");
  const added: Attributes = {};
  for (const [key, value] of Object.entries(readCharts)) {
    if (!hasSaved(saved, key)) added[key] = value;
  }

  return {
    values,
    filled,
    conflicts,
    notes: notes.trim() === "" && review.notes.trim() !== "" ? review.notes : null,
    added,
    addedCharts: chartKeys.filter((key) => key in added),
    lists: allLists,
  };
}

/** The value to put in the form for the user's choice. */
export function chosenValue(conflict: RereadConflict, choice: RereadChoice): FormValue {
  return choice === "read" ? conflict.readValue : conflict.savedValue;
}

const chartNames: Record<ChartKey, string> = {
  yardage_chart: "yardage chart",
  body_measurement_chart: "body measurement chart",
  finished_measurements: "finished measurements",
};

const listNames: Record<string, string> = {
  views: "views",
  fabric_recommendations: "fabric recommendations",
  notions_required: "notions",
};

/** "a", "a and b", "a, b, and c". */
function joined(words: string[]): string {
  if (words.length <= 2) return words.join(" and ");
  return `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

/** What the new read added, in words. */
export function rereadSummary(reread: Reread, definitions: AttributeDefinition[]): string {
  const label = (key: string) => definitions.find((d) => d.key === key)?.label ?? key;
  const parts: string[] = [];
  if (reread.filled.length > 0) parts.push(`Filled in ${joined(reread.filled.map(label))}.`);
  if (reread.notes) parts.push("Added notes.");
  if (reread.addedCharts.length > 0) {
    parts.push(`Will add the ${joined(reread.addedCharts.map((k) => chartNames[k]))} when you save, to spot-check on the pattern's page.`);
  }
  const lists = Object.keys(reread.added).filter((k) => !(chartKeys as string[]).includes(k));
  if (lists.length > 0) parts.push(`Will add the ${joined(lists.map((k) => listNames[k] ?? k))} when you save.`);
  if (reread.conflicts.length > 0) {
    const n = reread.conflicts.length;
    parts.push(`${n === 1 ? "One detail reads" : `${n} details read`} differently from what's saved: choose below.`);
  }
  return parts.length > 0 ? parts.join(" ") : "The pattern already has everything the new read found.";
}
