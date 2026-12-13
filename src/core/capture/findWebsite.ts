import type { PatternDetails, WebsiteSearchProposal } from "@/core/ai/findPatternWebsite";

/**
 * Asks the server to find a pattern's website from its brand, name, and
 * number (CAP-11). The answer is a proposal for the user to confirm before
 * the page is read. Runs in the browser.
 */

export type WebsiteSearch = { proposal: WebsiteSearchProposal; seconds: number };
export type WebsiteSearchOutcome = { ok: true; search: WebsiteSearch } | { ok: false; failure: { kind: string; message: string } };

export const findEndpoint = "/api/website/find";

export async function findWebsite(details: PatternDetails, fetcher: typeof fetch = fetch): Promise<WebsiteSearchOutcome> {
  let response: Response;
  try {
    response = await fetcher(findEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(details),
    });
  } catch {
    return { ok: false, failure: { kind: "offline", message: "No connection. Try again when you're back online." } };
  }
  const data: unknown = await response.json().catch(() => null);
  if (response.ok && typeof data === "object" && data !== null && "proposal" in data) return { ok: true, search: data as WebsiteSearch };
  const error = (data as { error?: { kind?: string; message?: string } } | null)?.error;
  return { ok: false, failure: { kind: error?.kind ?? "unavailable", message: error?.message ?? "Something went wrong. Try again." } };
}
