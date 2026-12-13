import type { SearchRequest, SearchResult } from "./claude";
import { AiServiceError } from "./errors";
import { cleanPatternLink } from "./readPatternWebsite";

/**
 * Finds a pattern's website from the brand, name, and number read from a
 * photo of it (CAP-11, decision 0018). Many PDF patterns have no charts on
 * the printed cover, but the publisher's page has them.
 *
 * The result is only a proposal: the user confirms a link before the app
 * reads it with readPatternWebsite. Nothing is fetched or saved here.
 *
 * Provider-neutral: the caller passes in the function that searches, so this
 * file can be tested without a network. Only the pattern's brand, name, and
 * number go to the provider (DATA-3).
 */

export type PatternDetails = {
  brand: string | null;
  name: string | null;
  number: string | null;
};

export type WebsiteLink = {
  /** The page's address, cleaned of tracking parameters, ready to read and save. */
  url: string;
  /** The page's title, as the search found it. */
  title: string | null;
};

export type WebsiteSearchProposal = {
  /** The likeliest page for this pattern, or null if none was found. */
  link: WebsiteLink | null;
  /** Other pages that may be the pattern's, likeliest first, for the user to choose from. */
  others: WebsiteLink[];
  /** What was searched for, in words, such as "Sample Patterns Hansie 3185". */
  searchedFor: string;
};

/** The most searches one request runs: the search, and a couple more if the first misses. */
export const maxWebsiteSearches = 3;

/** The most links proposed: the likeliest, and two others. */
export const maxProposedLinks = 3;

/** The details in words, for the search and the screen. Null without a brand and a name or number. */
export function searchTerms(details: PatternDetails): string | null {
  const clean = (s: string | null) => s?.replace(/\s+/g, " ").trim() || null;
  const brand = clean(details.brand);
  const name = clean(details.name);
  const number = clean(details.number);
  if (!brand || (!name && !number)) return null;
  // A name that already holds the number, such as "Hansie 3185", isn't repeated.
  const parts = [brand, name, number && name?.includes(number) ? null : number];
  return parts.filter(Boolean).join(" ");
}

export function searchRequest(terms: string): SearchRequest {
  return {
    system: [
      "You find a sewing pattern's own page on its publisher's website, so another step can read its size and fabric charts.",
      "Search for the pattern the user names. Look for the page on the brand's own website that sells or describes this exact pattern.",
      "- Prefer the brand's own site over shops that resell it, marketplaces such as Etsy, blogs, reviews, Pinterest, and pattern databases.",
      "- It must be this exact pattern. A number with something added, such as \"3185-BONUS\" for 3185, a bundle, a class, a free add-on, or a pattern with a similar name is a different pattern.",
      "- If the brand has a separate English page for the pattern, prefer it.",
      "When you're done, list the likeliest pages, best first, one per line, starting with \"LINK: \". Copy each address exactly as the search found it.",
      `List at most ${maxProposedLinks}. List only pages that may be this pattern's own page. If you found none, answer only: NONE.`,
    ].join("\n"),
    input: `The pattern: ${terms}`,
    maxSearches: maxWebsiteSearches,
  };
}

export async function findPatternWebsiteWith(
  search: (request: SearchRequest) => Promise<SearchResult>,
  details: PatternDetails,
): Promise<WebsiteSearchProposal> {
  const terms = searchTerms(details);
  if (!terms) throw new AiServiceError("unreadable", "The pattern needs a brand and a name or number to search for.");
  const found = await search(searchRequest(terms));
  if (found.results.length === 0 && found.failures.length > 0) {
    throw new AiServiceError("unavailable", `The search couldn't be run (${found.failures.join(", ")}).`);
  }
  const links = proposedLinks(found);
  return { link: links[0] ?? null, others: links.slice(1), searchedFor: terms };
}

/**
 * The links the answer listed, best first. Only addresses the search
 * actually found are kept, so a link that was made up or misread isn't
 * proposed. Each is cleaned of tracking parameters, such as ?srsltid=.
 */
export function proposedLinks(found: SearchResult): WebsiteLink[] {
  const byAddress = new Map<string, { url: string; title: string }>();
  for (const r of found.results) {
    const clean = cleanPatternLink(r.url);
    if (clean && !byAddress.has(clean)) byAddress.set(clean, r);
  }
  const links: WebsiteLink[] = [];
  for (const line of found.answer.split("\n")) {
    const m = /^\s*[-*]?\s*LINK:\s*(\S+)\s*$/i.exec(line);
    if (!m) continue;
    const clean = cleanPatternLink(m[1].replace(/^[<(]|[>).,]$/g, ""));
    const result = clean ? byAddress.get(clean) : undefined;
    if (!clean || !result || links.some((l) => l.url === clean)) continue;
    links.push({ url: clean, title: result.title.trim() || null });
    if (links.length === maxProposedLinks) break;
  }
  return links;
}
