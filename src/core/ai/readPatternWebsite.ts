import type { AttributeDefinition, Lists } from "@/core/attributes/types";
import { editableDefinitions } from "@/core/attributes/values";
import type { FetchedPage, FetchRequest, FetchResult, JsonRequest } from "./claude";
import { AiServiceError } from "./errors";
import type { ProposedValue } from "./extractAttributes";
import { checkSleeve, sleevePrompt, sleeveSchema, type SleeveProposal } from "./readPatternSleeve";

/**
 * Reads a pattern from its website: the pattern's page and any size,
 * measurement, or fabric chart PDFs it links to (CAP-5, decision 0018).
 * The result is the same proposal as a sleeve read, checked by the same
 * code, so the review and spot check don't change (CAP-6).
 *
 * Provider-neutral: the caller passes in the functions that fetch and read,
 * so this file can be tested without a network. Pages are fetched on the
 * provider's side, never by the app's server. Only the address and the
 * pattern's details go to the provider (DATA-3). Nothing is saved here.
 */

export type WebsiteInput = {
  /** The pattern's web address, as the user gave or confirmed it. */
  url: string;
  definitions: AttributeDefinition[];
  lists: Lists;
};

export type WebsiteProposal = SleeveProposal & {
  /** The address to save as the Pattern link, without tracking parameters. */
  link: string;
  /** The pages and PDFs that were read. */
  pagesRead: string[];
};

/** The most pages and PDFs one read fetches: the pattern's page and a few chart documents. */
export const maxWebsiteFetches = 5;

// Parameters added by search engines, ads, newsletters, and shop search and
// recommendations, such as Shopify's _pos, _psq, _su_rec, and pr_rec_id.
// They don't change the page.
const trackingParameter = /^(utm_.+|_.*|pr_.+|srsltid|gclid|gbraid|wbraid|fbclid|msclkid|mc_cid|mc_eid|igshid|ref|ref_src)$/i;

/** The longest address the reading service fetches. */
export const maxLinkLength = 250;

/**
 * The address as it should be saved: http or https only, without tracking
 * parameters or a #fragment, and without any query at all if it's still
 * longer than the reading service fetches. Null if it isn't a web address.
 */
export function cleanPatternLink(text: string): string | null {
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname.includes(".")) return null;
  for (const key of [...url.searchParams.keys()]) {
    if (trackingParameter.test(key)) url.searchParams.delete(key);
  }
  url.hash = "";
  // Still too long to fetch: the page's own address is almost always enough.
  if (url.toString().length > maxLinkLength) url.search = "";
  return url.toString();
}

export function fetchRequest(link: string): FetchRequest {
  return {
    system: [
      "You fetch a sewing pattern's web page and its chart documents, so another step can read them.",
      "1. Fetch the address the user gives. If the page is in another language and links to an English version of the same pattern, fetch the English page too.",
      "2. If the page links to the pattern's size chart, body measurements, finished measurements, or fabric requirements as a separate page or PDF, such as \"Size and fabric charts\" or \"View size chart\", fetch those too. When both an imperial and a metric version are offered, fetch only the imperial one.",
      "Fetch each chart document once. If the same file is linked from two addresses, such as a shop's file server and an older website, fetch only one.",
      "Fetch nothing else: no other patterns, shop pages, blogs, reviews, or search results.",
      "When you're done, answer with the single word: done.",
    ].join("\n"),
    input: `The pattern's page: ${link}`,
    maxFetches: maxWebsiteFetches,
  };
}

export async function readPatternWebsiteWith(
  fetchPages: (request: FetchRequest) => Promise<FetchResult>,
  readJson: (request: JsonRequest) => Promise<unknown>,
  input: WebsiteInput,
): Promise<WebsiteProposal> {
  const link = cleanPatternLink(input.url);
  if (!link) throw new AiServiceError("unreadable", "That isn't a web address the app can read.");
  if (link.length > maxLinkLength) throw new AiServiceError("unreadable", "The web address is too long to read.");

  const fetched = await fetchPages(fetchRequest(link));
  fetched.pages = withoutCopies(fetched.pages);
  if (fetched.pages.length === 0) {
    const codes = fetched.failures.map((f) => f.code).join(", ") || "nothing fetched";
    throw new AiServiceError("unreadable", `The website couldn't be read (${codes}).`);
  }

  const simple = editableDefinitions(input.definitions).filter((d) => d.key !== "pattern_link");
  const answer = await readJson({
    kind: "sleeve",
    documents: fetched.pages,
    system: sleevePrompt(simple, input.lists, "website"),
    input: "Read this pattern. The documents are its web page and any chart documents it links to.",
    schema: sleeveSchema(simple),
  });
  const proposal = checkSleeve(answer, input.definitions, input.lists);

  const values: ProposedValue[] = proposal.values.filter((v) => v.key !== "pattern_link");
  const linkDefinition = input.definitions.find((d) => d.key === "pattern_link");
  if (linkDefinition) values.push({ key: "pattern_link", label: linkDefinition.label, value: link, text: link });

  // CAP-7: say what's missing, so the user can add photos of the charts instead.
  const toCheck = [...proposal.toCheck];
  const has = new Set(input.definitions.map((d) => d.key));
  if (has.has("yardage_chart") && proposal.charts.yardage_chart.length === 0) {
    toCheck.push("No yardage chart was found on the website. Add photos of the chart, or check the pattern's size chart link.");
  }
  if (has.has("body_measurement_chart") && proposal.charts.body_measurement_chart.length === 0) {
    toCheck.push("No body measurement chart was found on the website. Add photos of the chart, or check the pattern's size chart link.");
  }
  const chartFailures = fetched.failures.filter((f) => f.url !== null && f.url !== link);
  for (const f of chartFailures) toCheck.push(`A linked page couldn't be read: ${f.url}`);

  return { ...proposal, values, toCheck, link, pagesRead: fetched.pages.map((p) => p.url) };
}

/**
 * Drops a second copy of the same page or PDF, such as one chart PDF linked
 * from two addresses, so a chart isn't read twice. A copy has the same
 * content, or is a PDF with the same file name.
 */
export function withoutCopies(pages: FetchedPage[]): FetchedPage[] {
  const seen = new Set<string>();
  return pages.filter((page) => {
    const keys = [`data:${page.data}`];
    if (page.kind === "pdf") keys.push(`pdf:${fileName(page.url)}`);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
}

function fileName(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "").toLowerCase();
  } catch {
    return url;
  }
}
