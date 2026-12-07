import { after, connection } from "next/server";
import { AiServiceError, readPatternWebsite, saveAiJobFailure, saveAiJobResult, startAiJob, withAiJob } from "@/core/ai";
import { cleanPatternLink } from "@/core/ai/readPatternWebsite";
import { createClient } from "@/lib/supabase/server";
import { failureOf as failureIn, noStore, patternSetup, problem, readJobState, statusFor } from "../../patternReads";

// A website read fetches the page and its chart PDFs, then reads them: a minute or more.
export const maxDuration = 300;

/**
 * POST { url } to start reading a pattern from its website (CAP-5, decision
 * 0018). Like a sleeve read, the answer comes back at once with a job id and
 * the read goes on here even if the phone sleeps. The screen asks
 * GET ?job=<id> until the proposal is ready. Nothing is saved to the pattern
 * (CAP-6). Pages are fetched by the AI provider, not by this server.
 */
export async function POST(request: Request) {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return problem(401, "signed_out", "Sign in again, then try again.");

  const body: unknown = await request.json().catch(() => null);
  const url = typeof (body as { url?: unknown } | null)?.url === "string" ? (body as { url: string }).url : "";
  if (!cleanPatternLink(url)) return problem(400, "bad_request", "Enter the pattern's web address, such as https://… .");

  const setup = await patternSetup(supabase);
  if (!setup) return problem(400, "bad_request", "Patterns aren't set up.");
  const { definitions, lists } = setup;

  let jobId: string | null;
  try {
    jobId = await startAiJob(supabase, "website");
  } catch (error) {
    return failed(error);
  }

  // If the job couldn't be recorded, read while the screen waits.
  if (!jobId) {
    try {
      const started = Date.now();
      const proposal = await withAiJob(supabase, "website", () => readPatternWebsite({ url, definitions, lists }));
      return Response.json({ proposal, definitions, lists, seconds: Math.round((Date.now() - started) / 1000) }, noStore);
    } catch (error) {
      return failed(error);
    }
  }

  const job = jobId;
  after(async () => {
    const started = Date.now();
    try {
      const proposal = await readPatternWebsite({ url, definitions, lists });
      await saveAiJobResult(supabase, job, { proposal, definitions, lists, seconds: Math.round((Date.now() - started) / 1000) });
    } catch (error) {
      console.error("Website read failed:", error);
      await saveAiJobFailure(supabase, job, failureOf(error));
    }
  });
  return Response.json({ job }, { status: 202, ...noStore });
}

/** Where a started read is: running, done with the proposal, or failed with a reason to show. */
export async function GET(request: Request) {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return problem(401, "signed_out", "Sign in again, then try again.");
  return readJobState(supabase, request);
}

function failureOf(error: unknown) {
  const failure = failureIn(
    error,
    "This website couldn't be read. Add the pattern from photos instead, and keep the link.",
    "Website reading isn't set up on this server yet.",
  );
  // Previews say why, such as "url_not_accessible", for the site test (M3b).
  const preview = process.env.NEXT_PUBLIC_VERCEL_ENV !== "production";
  if (preview && failure.kind === "unreadable" && error instanceof Error) {
    return { ...failure, message: `${failure.message} Preview detail: ${error.message}` };
  }
  return failure;
}

function failed(error: unknown) {
  if (!(error instanceof AiServiceError)) console.error("Website read failed:", error);
  const f = failureOf(error);
  return problem(statusFor(f.kind), f.kind, f.message);
}
