import type { SupabaseClient } from "@supabase/supabase-js";
import { AiServiceError } from "./errors";

/**
 * Counts AI use: every call to an AI provider adds a row to ai_jobs, so one
 * query gives a user's use for the month (BETA-5, architecture Section 6).
 *
 * Before a call, the count is checked against STASH_AI_MONTHLY_LIMIT. With
 * no limit set, as in the alpha, nothing is ever refused, but use is still
 * counted.
 */

export type AiJobKind = "voice" | "voice_text" | "sleeve" | "website" | "website_search";

/** The monthly limit from the server setting, or null for no limit. */
export function monthlyLimit(value = process.env.STASH_AI_MONTHLY_LIMIT): number | null {
  const n = Number(value?.trim());
  return value?.trim() && Number.isInteger(n) && n >= 0 ? n : null;
}

/** The start of the current calendar month, in UTC. */
export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * Checks the limit, then records the call as running. Returns the job's id,
 * or null if it couldn't be recorded: then the call still goes ahead, so a
 * counting problem never blocks voice entry or reading in the alpha.
 */
export async function startAiJob(
  supabase: SupabaseClient,
  kind: AiJobKind,
  options: { limit?: number | null; now?: Date } = {},
): Promise<string | null> {
  const limit = options.limit === undefined ? monthlyLimit() : options.limit;
  if (limit !== null) {
    const { count, error } = await supabase
      .from("ai_jobs")
      .select("id", { count: "exact", head: true })
      .gte("created_at", monthStart(options.now).toISOString());
    if (error) console.error("AI use couldn't be counted:", error.message);
    else if ((count ?? 0) >= limit) {
      throw new AiServiceError(
        "limit",
        "You've reached this month's limit for voice descriptions and photo reading. It resets at the start of next month.",
      );
    }
  }

  const { data, error } = await supabase.from("ai_jobs").insert({ kind }).select("id").single();
  if (error) {
    console.error("AI use couldn't be recorded:", error.message);
    return null;
  }
  return data.id as string;
}

/** Records how the call ended. Errors here are logged, never shown. */
export async function finishAiJob(supabase: SupabaseClient, id: string | null, error?: unknown): Promise<void> {
  if (!id) return;
  const message = error instanceof Error ? error.message : error ? String(error) : null;
  const { error: updateError } = await supabase
    .from("ai_jobs")
    .update({ status: message ? "failed" : "done", error: message, finished_at: new Date().toISOString() })
    .eq("id", id);
  if (updateError) console.error("AI use couldn't be finished:", updateError.message);
}

/** Runs one AI call with its use recorded: checks the limit, records it, and marks how it ended. */
export async function withAiJob<T>(supabase: SupabaseClient, kind: AiJobKind, call: () => Promise<T>): Promise<T> {
  const id = await startAiJob(supabase, kind);
  try {
    const result = await call();
    await finishAiJob(supabase, id);
    return result;
  } catch (error) {
    await finishAiJob(supabase, id, error);
    throw error;
  }
}

/** A failure saved with a job, so a screen that checks back later can say what went wrong. */
export type AiJobFailure = { kind: string; message: string };

/** Saves a finished job's result for whoever checks back later (CAP-10). */
export async function saveAiJobResult(supabase: SupabaseClient, id: string, result: unknown): Promise<void> {
  const { error } = await supabase
    .from("ai_jobs")
    .update({ status: "done", result, error: null, finished_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("AI job result couldn't be saved:", error.message);
}

/** Saves why a job failed, in words a screen can show. */
export async function saveAiJobFailure(supabase: SupabaseClient, id: string, failure: AiJobFailure): Promise<void> {
  const { error } = await supabase
    .from("ai_jobs")
    .update({ status: "failed", result: { failure }, error: failure.message, finished_at: new Date().toISOString() })
    .eq("id", id);
  if (error) console.error("AI job failure couldn't be saved:", error.message);
}

/** A job as a screen sees it while waiting: still running, done with a result, or failed. */
export type AiJobState =
  | { status: "running" }
  | { status: "done"; result: unknown }
  | { status: "failed"; failure: AiJobFailure }
  | { status: "missing" };

export async function getAiJob(supabase: SupabaseClient, id: string): Promise<AiJobState> {
  const { data, error } = await supabase.from("ai_jobs").select("status, result, error").eq("id", id).maybeSingle();
  if (error || !data) return { status: "missing" };
  if (data.status === "done") return { status: "done", result: data.result };
  if (data.status === "failed") {
    const saved = (data.result as { failure?: AiJobFailure } | null)?.failure;
    return { status: "failed", failure: saved ?? { kind: "unavailable", message: data.error ?? "Something went wrong. Try again." } };
  }
  return { status: "running" };
}
