import type { SleeveProposal } from "@/core/ai/readPatternSleeve";
import type { WebsiteProposal } from "@/core/ai/readPatternWebsite";
import type { AttributeDefinition, Lists } from "@/core/attributes/types";

/**
 * Starts a pattern read on the server, from photos (CAP-4) or a website
 * (CAP-5), then checks back until it's done. The read goes on there even if the phone sleeps or drops its
 * connection, so waiting here simply keeps asking: a missed check isn't a
 * failure. Runs in the browser.
 */

export type PatternRead = { proposal: SleeveProposal | WebsiteProposal; definitions: AttributeDefinition[]; lists: Lists; seconds: number };
export type PatternReadFailure = { kind: string; message: string };
export type PatternReadOutcome = { ok: true; read: PatternRead } | { ok: false; failure: PatternReadFailure };

export type ReadDeps = {
  fetcher?: typeof fetch;
  /** Waits between checks. Tests pass one that doesn't really wait. */
  wait?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Told the job id as soon as the read starts, so a reloaded page can pick it up. */
  onStarted?: (job: string) => void;
  /** Where the read runs: photo reads by default, or "/api/website/read". */
  endpoint?: string;
};

const sleeveEndpoint = "/api/sleeve/read";
export const websiteEndpoint = "/api/website/read";

const checkEveryMs = 3000;
/** Give up waiting after this long. A read normally takes about a minute. */
const giveUpAfterMs = 6 * 60 * 1000;

const isRead = (data: unknown): data is PatternRead =>
  typeof data === "object" && data !== null && "proposal" in data && "lists" in data;

export async function startPatternRead(photos: Blob[], deps: ReadDeps = {}): Promise<PatternReadOutcome> {
  const body = new FormData();
  photos.forEach((p, i) => body.append("photos", p, `page-${i + 1}.jpg`));
  return start({ method: "POST", body }, { ...deps, endpoint: sleeveEndpoint });
}

/** Starts reading a pattern from its web address (CAP-5). */
export async function startWebsiteRead(url: string, deps: ReadDeps = {}): Promise<PatternReadOutcome> {
  const request = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) };
  return start(request, { ...deps, endpoint: websiteEndpoint });
}

async function start(init: RequestInit, deps: ReadDeps & { endpoint: string }): Promise<PatternReadOutcome> {
  const fetcher = deps.fetcher ?? fetch;
  let response: Response;
  try {
    response = await fetcher(deps.endpoint, init);
  } catch {
    return { ok: false, failure: { kind: "offline", message: "No connection. Try again when you're back online." } };
  }
  const data: unknown = await response.json().catch(() => null);
  if (response.ok && isRead(data)) return { ok: true, read: data }; // Read while waiting, when the job couldn't be recorded.
  const job = (data as { job?: unknown } | null)?.job;
  if (response.status === 202 && typeof job === "string") {
    deps.onStarted?.(job);
    return waitForPatternRead(job, deps);
  }
  return { ok: false, failure: failureFrom(data) };
}

/** Keeps asking how a started read is going until it's done, failed, or taking far too long. */
export async function waitForPatternRead(job: string, deps: ReadDeps = {}): Promise<PatternReadOutcome> {
  const fetcher = deps.fetcher ?? fetch;
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const started = now();
  while (now() - started < giveUpAfterMs) {
    let response: Response;
    try {
      response = await fetcher(`${deps.endpoint ?? sleeveEndpoint}?job=${encodeURIComponent(job)}`, { cache: "no-store" });
    } catch {
      // Asleep or offline: the read goes on, so try again shortly.
      await wait(checkEveryMs);
      continue;
    }
    const data: unknown = await response.json().catch(() => null);
    if (response.ok && isRead(data)) return { ok: true, read: data };
    if (response.status === 202) {
      await wait(checkEveryMs);
      continue;
    }
    return { ok: false, failure: failureFrom(data) };
  }
  return { ok: false, failure: { kind: "unavailable", message: "The read is taking much longer than usual. Try reading again." } };
}

function failureFrom(data: unknown): PatternReadFailure {
  const error = (data as { error?: Partial<PatternReadFailure> } | null)?.error;
  return { kind: error?.kind ?? "unavailable", message: error?.message ?? "Something went wrong. Try again." };
}
