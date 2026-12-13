import type { SleeveCharts } from "@/core/ai/readPatternSleeve";
import type { FormValue } from "@/core/attributes/values";
import { startPhotoReview, setReviewValue, type Review } from "@/core/voice/review";
import type { PatternRead } from "./readPattern";
import { checkedCharts, startSpotCheck, type ChartKey, type SpotCheck } from "./spotCheck";

/**
 * Combining a photo read with a read of the pattern's website, after the user
 * confirms the website on Add an item (CAP-5, CAP-11, decision 0018). The
 * photos are of the pattern in hand, so they come first: the website fills in
 * what the photos didn't have (product owner, 2026-12-13). Short details both
 * give differently are shown side by side for the user to choose, as with
 * voice and photo (VOICE-7). Pure functions, so the screen only shows the state.
 */

const listKeys = ["views", "fabric_recommendations", "notions_required"] as const;

/** A detail the photos and the website give differently, with both values as the review holds them. */
export type WebsiteConflict = {
  key: string;
  label: string;
  photo: string;
  website: string;
  photoValue: FormValue;
  websiteValue: FormValue;
};

export type WebsiteChoice = "photo" | "website";

export type CombinedRead = {
  read: PatternRead;
  review: Review;
  conflicts: WebsiteConflict[];
  /** Details the website filled in, by key. */
  filled: string[];
  /** Charts that came from the website, which the spot check compares with the website. */
  websiteCharts: ChartKey[];
};

/** A form value in words: list values by their labels, several joined with commas. */
function shown(review: Review, key: string, value: FormValue): string {
  const def = review.definitions.find((d) => d.key === key);
  const labels = def?.listKey ? (review.lists[def.listKey] ?? []) : [];
  const one = (v: string) => labels.find((l) => l.value === v)?.label ?? v;
  return (Array.isArray(value) ? value.map(one).join(", ") : one(value)).trim();
}

const blank = (value: FormValue | undefined) =>
  value === undefined || (Array.isArray(value) ? value.length === 0 : value.trim() === "");

/**
 * The photo read and its review, with the website read added. Charts and
 * lists the photos have stay as they are; the website's are used only where
 * the photos have none. Details the photos' review doesn't have are filled
 * in from the website. The Pattern link the user confirmed is kept.
 */
export function combineWebsiteRead(photoRead: PatternRead, photoReview: Review, websiteRead: PatternRead): CombinedRead {
  const website = startPhotoReview(websiteRead);
  const lists = { ...websiteRead.lists, ...photoReview.lists };

  // Details.
  let review: Review = { ...photoReview, lists };
  const filled: string[] = [];
  const conflicts: WebsiteConflict[] = [];
  for (const key of website.keys) {
    if (key === "pattern_link") continue; // The page the user confirmed.
    const theirs = website.values[key];
    if (blank(theirs)) continue;
    const ours = photoReview.keys.includes(key) ? photoReview.values[key] : undefined;
    if (blank(ours)) {
      review = setReviewValue(review, key, theirs);
      filled.push(key);
      continue;
    }
    const photo = shown(review, key, ours!);
    const site = shown(review, key, theirs);
    if (photo.toLowerCase() !== site.toLowerCase()) {
      const label = review.definitions.find((d) => d.key === key)?.label ?? key;
      conflicts.push({ key, label, photo, website: site, photoValue: ours!, websiteValue: theirs });
    }
  }
  if (filled.length > 0) {
    const shownKeys = new Set([...review.keys, ...filled]);
    review = { ...review, keys: review.definitions.filter((d) => shownKeys.has(d.key)).map((d) => d.key) };
  }
  if (review.notes.trim() === "" && website.notes.trim() !== "") review = { ...review, notes: website.notes };

  // Charts and lists.
  const ours = photoRead.proposal.charts;
  const theirs = websiteRead.proposal.charts;
  const charts = { ...ours } as SleeveCharts;
  const websiteCharts: ChartKey[] = [];
  let tookList = false;
  for (const key of checkedCharts) {
    if (ours[key].length === 0 && theirs[key].length > 0) {
      (charts as Record<string, unknown[]>)[key] = theirs[key];
      websiteCharts.push(key);
    }
  }
  for (const key of listKeys) {
    if (ours[key].length === 0 && theirs[key].length > 0) {
      (charts as Record<string, unknown[]>)[key] = theirs[key];
      tookList = true;
    }
  }

  // The website's notes on what to check, when anything came from it.
  const used = filled.length > 0 || conflicts.length > 0 || websiteCharts.length > 0 || tookList;
  const toCheck = [
    ...photoRead.proposal.toCheck,
    ...(used ? websiteRead.proposal.toCheck.map((t) => `From the website: ${t}`) : []),
  ];

  return {
    read: { ...photoRead, lists, proposal: { ...photoRead.proposal, charts, toCheck } },
    review,
    conflicts,
    filled,
    websiteCharts,
  };
}

/** The review with the user's choice for a detail the photos and the website give differently. */
export function chooseWebsiteValue(review: Review, conflict: WebsiteConflict, choice: WebsiteChoice): Review {
  const value = choice === "photo" ? conflict.photoValue : conflict.websiteValue;
  const keys = review.keys.includes(conflict.key)
    ? review.keys
    : review.definitions.filter((d) => d.key === conflict.key || review.keys.includes(d.key)).map((d) => d.key);
  return { ...setReviewValue(review, conflict.key, value), keys };
}

/** The spot check with entries added for the charts that came from the website. Entries already checked stay. */
export function withWebsiteCharts(check: SpotCheck | null, charts: SleeveCharts, websiteCharts: ChartKey[]): SpotCheck {
  const added = websiteCharts.length > 0 ? startSpotCheck(charts, websiteCharts).items : [];
  return { items: [...(check?.items ?? []), ...added] };
}

const chartNames: Record<ChartKey, string> = {
  yardage_chart: "yardage chart",
  body_measurement_chart: "body measurement chart",
  finished_measurements: "finished measurements",
};

/** "a", "a and b", "a, b, and c". */
function joined(words: string[]): string {
  if (words.length <= 2) return words.join(" and ");
  return `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

/** What the website added, in words, to show once it's read. */
export function websiteSummary(combined: CombinedRead): string {
  const label = (key: string) => combined.review.definitions.find((d) => d.key === key)?.label ?? key;
  const parts: string[] = [];
  if (combined.filled.length > 0) parts.push(`Filled in ${joined(combined.filled.map(label))}.`);
  if (combined.websiteCharts.length > 0) {
    parts.push(`Added the ${joined(combined.websiteCharts.map((k) => chartNames[k]))} the photos didn't have.`);
  }
  if (combined.conflicts.length > 0) {
    const n = combined.conflicts.length;
    parts.push(`${n === 1 ? "One detail differs" : `${n} details differ`} from the photos: choose under Choose one, near Save.`);
  }
  return parts.length > 0 ? parts.join(" ") : "The photos already had everything the website gave.";
}
