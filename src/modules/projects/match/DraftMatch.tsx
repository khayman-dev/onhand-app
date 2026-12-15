"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { ErrorText } from "@/components/Field";
import { getItemTypes } from "@/core/capture/itemTypes";
import { useDraftItem } from "@/core/extensions/draft";
import type { AdviceLists } from "@/modules/projects/rules/advice";
import type { MatchRules } from "@/modules/projects/rules/match";
import { FabricMatches } from "./FabricMatches";
import { getAdviceLists, getMatchRules, loadCandidates, notionTypes } from "./load";
import { LeftOut, MatchGroup, Unclear } from "./MatchRows";
import { NotionMatches } from "./NotionMatches";
import { patternResults, patternWording, type Candidate } from "./results";

type Loaded = { collectionTypeId: string; itemTypeKey: string; rules: MatchRules | null; lists: AdviceLists; candidates: Candidate[] };

/**
 * On Add an item: checks a fabric or pattern against the stash before it's
 * saved (MATCH-4), with the same rules and groups as on a saved item's page
 * (MATCH-5 to MATCH-7). The stash is read when the user asks, and the results
 * follow the details as they change. Items don't open from here, so the
 * item being added isn't lost.
 */
export function DraftMatch() {
  const draft = useDraftItem();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Read again if the item type changes to one with other things to match.
  const current = loaded && draft && loaded.collectionTypeId === draft.collectionTypeId && loaded.itemTypeKey === draft.itemTypeKey ? loaded : null;

  async function check() {
    if (!draft) return;
    setLoading(true);
    setMessage(null);
    try {
      // Loaded when asked, so the add-on's registration doesn't load the browser client.
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { collectionTypeId, itemTypeKey } = draft;
      const typeKeys = itemTypeKey === "fabric" ? ["pattern"] : ["fabric", ...notionTypes];
      const itemTypes = await getItemTypes(supabase);
      const [rules, lists, candidates] = await Promise.all([
        getMatchRules(supabase, collectionTypeId),
        getAdviceLists(supabase, collectionTypeId),
        // The add-on is on here, so every status shows as saved (MOD-5).
        loadCandidates(supabase, itemTypes, collectionTypeId, typeKeys, (s) => s),
      ]);
      setLoaded({ collectionTypeId, itemTypeKey, rules, lists, candidates });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your stash couldn't be read. Try again.");
    }
    setLoading(false);
  }

  if (!draft) return null;
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-label text-muted">{draft.itemTypeKey === "fabric" ? "Patterns for this fabric" : "Match with my stash"}</h2>
      {!current ? (
        <>
          <p className="text-small text-subtle">
            {draft.itemTypeKey === "fabric"
              ? "See which patterns in your stash suggest a fabric like this one, before you save it."
              : "See which fabric and notions in your stash fit this pattern, before you save it."}
          </p>
          <Button variant="secondary" onClick={check} disabled={loading}>
            {loading ? "Checking…" : "Check against my stash"}
          </Button>
          <ErrorText>{message}</ErrorText>
        </>
      ) : !current.rules ? (
        <p className="text-small">Matching isn&rsquo;t set up for this kind of item.</p>
      ) : (
        <>
          <p className="text-caption text-subtle">Not saved yet. Save it below, or go back to discard it.</p>
          {draft.itemTypeKey === "fabric" ? (
            <FabricDraftResults attributes={draft.attributes} loaded={current} rules={current.rules} />
          ) : (
            <PatternDraftResults attributes={draft.attributes} loaded={current} rules={current.rules} />
          )}
        </>
      )}
    </div>
  );
}

/** Stash patterns for the fabric being added, checked for every view and size (MATCH-2). */
function FabricDraftResults({ attributes, loaded, rules }: { attributes: Record<string, unknown>; loaded: Loaded; rules: MatchRules }) {
  const results = useMemo(() => patternResults(attributes, loaded.candidates, rules, loaded.lists), [attributes, loaded, rules]);
  if (Object.keys(attributes).length === 0) {
    return <p className="text-small">Add the fabric&rsquo;s details, such as its type and amount, to match it.</p>;
  }
  return (
    <>
      {results.match.length + results.possible.length === 0 && (
        <p className="text-small">No pattern in your stash suggests a fabric like this one.</p>
      )}
      <MatchGroup title="Match" rows={results.match} backHref="/capture" linked={false} />
      <MatchGroup title="Possible match" rows={results.possible} backHref="/capture" linked={false} />
      <Unclear
        rows={results.unclear}
        what={["pattern", "patterns"]}
        hint="Add the fabric's type, fiber, or construction above to check these."
        backHref="/capture"
        linked={false}
      />
      <LeftOut rows={results.leftOut} what={["pattern doesn't", "patterns don't"]} backHref="/capture" linked={false} />
    </>
  );
}

/** Stash fabric and notions for the pattern being added, for every view and size (MATCH-1, MATCH-3). */
function PatternDraftResults({ attributes, loaded, rules }: { attributes: Record<string, unknown>; loaded: Loaded; rules: MatchRules }) {
  const wording = useMemo(() => patternWording(attributes, loaded.lists), [attributes, loaded.lists]);
  const fabrics = useMemo(() => loaded.candidates.filter((c) => c.type === "fabric"), [loaded]);
  const notionItems = useMemo(() => loaded.candidates.filter((c) => c.type !== "fabric"), [loaded]);
  if (wording.advice.length === 0 && wording.notions.length === 0) {
    return <p className="text-small">Read the pattern&rsquo;s photos first, so its fabric suggestions and notions can be matched.</p>;
  }
  return (
    <>
      <FabricMatches
        fabrics={fabrics}
        advice={wording.advice}
        yardage={wording.yardage}
        sizeOrder={wording.sizeOrder}
        rules={rules}
        lists={loaded.lists}
        selection={null}
        views={[]}
        backHref="/capture"
        linked={false}
      />
      <NotionMatches
        needs={wording.notions}
        items={notionItems}
        yardage={wording.yardage}
        sizeOrder={wording.sizeOrder}
        rules={rules}
        selection={null}
        views={[]}
        backHref="/capture"
        linked={false}
      />
    </>
  );
}
