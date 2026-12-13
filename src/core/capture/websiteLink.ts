import type { PatternDetails } from "@/core/ai/findPatternWebsite";
import type { SleeveCharts } from "@/core/ai/readPatternSleeve";
import { searchTerms } from "@/core/ai/findPatternWebsite";
import { cleanPatternLink } from "@/core/ai/readPatternWebsite";
import { setReviewValue, type Review } from "@/core/voice/review";

/**
 * Finding a pattern's website after a photo read, on Add an item (CAP-11,
 * decision 0018). The search uses the brand, name, and number as reviewed,
 * and the page the user confirms becomes the Pattern link (CAP-5). Pure
 * functions, so the screen only shows the state.
 */

const text = (review: Review, key: string): string | null => {
  const value = review.values[key];
  const s = (Array.isArray(value) ? value.join(" ") : (value ?? "")).trim();
  return s === "" ? null : s;
};

/** The details to search with, as the review has them now. Null without a brand and a name or number. */
export function searchDetails(review: Review): PatternDetails | null {
  const details = { brand: text(review, "brand"), name: text(review, "pattern_name"), number: text(review, "pattern_number") };
  return searchTerms(details) ? details : null;
}

/** Whether to look for the website: the pattern type has a Pattern link, the review has none yet, and there's enough to search with. */
export function shouldFindWebsite(review: Review): boolean {
  return review.definitions.some((d) => d.key === "pattern_link") && text(review, "pattern_link") === null && searchDetails(review) !== null;
}

/**
 * Whether to look for the website without being asked: only when the photos
 * are missing the yardage chart or the body measurement chart. With both,
 * the photos have what's needed, so the search waits for a tap (product
 * owner, 2026-12-13).
 */
export function searchOnItsOwn(review: Review, charts: SleeveCharts): boolean {
  return shouldFindWebsite(review) && (charts.yardage_chart.length === 0 || charts.body_measurement_chart.length === 0);
}

/**
 * The review with the confirmed page as its Pattern link, cleaned of
 * tracking parameters. The link shows in the review with the other details,
 * in the item type's order, so it can still be changed or removed.
 */
export function withPatternLink(review: Review, url: string): Review {
  const link = cleanPatternLink(url);
  if (!link || !review.definitions.some((d) => d.key === "pattern_link")) return review;
  const shown = new Set([...review.keys, "pattern_link"]);
  const keys = review.definitions.filter((d) => shown.has(d.key)).map((d) => d.key);
  return { ...setReviewValue(review, "pattern_link", link), keys };
}
