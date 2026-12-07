import type { SupabaseClient } from "@supabase/supabase-js";
import { AiServiceError, getAiJob } from "@/core/ai";
import { getAttributeDefinitions, getLists } from "@/core/attributes/load";
import type { AttributeDefinition, Lists } from "@/core/attributes/types";
import { getItemTypes } from "@/core/capture/itemTypes";

/**
 * What the pattern read routes share: loading the pattern's attributes and
 * lists, answering how a started read is going, and failures in words.
 * Sleeve reads (CAP-4) and website reads (CAP-5) both use it.
 */

export const noStore = { headers: { "Cache-Control": "no-store" } };

/** The pattern item type's attributes, and every list they and the measurement chart use. Null if patterns aren't set up. */
export async function patternSetup(supabase: SupabaseClient): Promise<{ definitions: AttributeDefinition[]; lists: Lists } | null> {
  const pattern = (await getItemTypes(supabase)).find((t) => t.key === "pattern");
  if (!pattern) return null;
  const definitions = await getAttributeDefinitions(supabase, pattern.id);
  const listKeys = new Set(definitions.flatMap((d) => (d.listKey ? [d.listKey] : [])));
  for (const d of definitions) {
    if (typeof d.config.measurement_type_list === "string") listKeys.add(d.config.measurement_type_list);
  }
  const lists = await getLists(supabase, [...listKeys], pattern.collectionTypeId);
  return { definitions, lists };
}

/** Where a started read is: running, done with the proposal, or failed with a reason to show. */
export async function readJobState(supabase: SupabaseClient, request: Request): Promise<Response> {
  const id = new URL(request.url).searchParams.get("job");
  if (!id) return problem(400, "bad_request", "No read was named.");
  const state = await getAiJob(supabase, id);
  switch (state.status) {
    case "done":
      return Response.json(state.result, noStore);
    case "running":
      return Response.json({ status: "running" }, { status: 202, ...noStore });
    case "failed":
      return problem(statusFor(state.failure.kind), state.failure.kind, state.failure.message);
    default:
      return problem(404, "missing", "That read can't be found. Try reading again.");
  }
}

/** A failure in words for the screen, by kind. `unreadable` is what to say when the input couldn't be read. */
export function failureOf(error: unknown, unreadable: string, notConfigured: string): { kind: string; message: string } {
  if (error instanceof AiServiceError) {
    switch (error.kind) {
      case "unreadable":
        return { kind: "unreadable", message: unreadable };
      case "not_configured":
        return { kind: "not_configured", message: notConfigured };
      case "limit":
        return { kind: "limit", message: error.message };
      default:
        return { kind: "unavailable", message: "The service is busy or unreachable. Try again in a moment." };
    }
  }
  return { kind: "unavailable", message: "Something went wrong. Try again." };
}

export function statusFor(kind: string): number {
  return kind === "unreadable" ? 422 : kind === "limit" ? 429 : 503;
}

export function problem(status: number, kind: string, message: string) {
  return Response.json({ error: { kind, message } }, { status, ...noStore });
}
