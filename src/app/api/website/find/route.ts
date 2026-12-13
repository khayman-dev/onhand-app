import { connection } from "next/server";
import { AiServiceError, findPatternWebsite, withAiJob } from "@/core/ai";
import { searchTerms } from "@/core/ai/findPatternWebsite";
import { createClient } from "@/lib/supabase/server";
import { failureOf, noStore, problem, statusFor } from "../../patternReads";

// A search, and a couple more if the first misses: usually well under a minute.
export const maxDuration = 120;

/**
 * POST { brand, name, number } to find a pattern's website (CAP-11, decision
 * 0018). Answers with the likeliest page and a few others, for the user to
 * confirm before the page is read. Counts toward the monthly AI limit
 * (BETA-5). Nothing is fetched or saved.
 */
export async function POST(request: Request) {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return problem(401, "signed_out", "Sign in again, then try again.");

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (key: string) => (typeof body?.[key] === "string" ? (body[key] as string) : null);
  const details = { brand: text("brand"), name: text("name"), number: text("number") };
  if (!searchTerms(details)) return problem(400, "bad_request", "Enter the pattern's brand, and its name or number.");

  try {
    const started = Date.now();
    const proposal = await withAiJob(supabase, "website_search", () => findPatternWebsite(details));
    return Response.json({ proposal, seconds: Math.round((Date.now() - started) / 1000) }, noStore);
  } catch (error) {
    if (!(error instanceof AiServiceError)) console.error("Website search failed:", error);
    const f = failureOf(error, "The pattern's website couldn't be found. Add it from photos instead.", "Website search isn't set up on this server yet.");
    return problem(statusFor(f.kind), f.kind, f.message);
  }
}
