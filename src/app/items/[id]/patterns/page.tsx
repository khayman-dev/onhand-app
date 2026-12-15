import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { getItem } from "@/core/items/browse";
import { getAdviceLists, getMatchRules, loadCandidates } from "@/modules/projects/match/load";
import { LeftOut, MatchGroup, Unclear } from "@/modules/projects/match/MatchRows";
import { patternResults } from "@/modules/projects/match/results";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Patterns for this fabric · ${brand.displayName}`,
};

/** The patterns in the stash that suggest a fabric like this one, with the reason for each (MATCH-2, MATCH-5 to MATCH-7). */
export default function FabricPatternsPage({ params }: PageProps<"/items/[id]/patterns">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <FabricPatterns params={params} />
      </Suspense>
    </Screen>
  );
}

async function FabricPatterns({ params }: { params: PageProps<"/items/[id]/patterns">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  const offeredFor = await requireProjectsAddon(supabase);
  const [item, itemTypes, registry] = await Promise.all([getItem(supabase, id), getItemTypes(supabase), loadRegistry(supabase)]);
  // Only for fabric in collection types with matching rules (MOD-3).
  if (!item || !offeredFor.includes(item.collectionTypeId)) notFound();
  if (itemTypes.find((t) => t.id === item.itemTypeId)?.key !== "fabric") notFound();

  const [rules, lists, candidates] = await Promise.all([
    getMatchRules(supabase, item.collectionTypeId),
    getAdviceLists(supabase, item.collectionTypeId),
    loadCandidates(supabase, itemTypes, item.collectionTypeId, ["fabric", "pattern"], (s) => registry.displayStatus(s).value),
  ]);
  const title = candidates.find((c) => c.id === item.id)?.title ?? "Fabric";
  const backHref = `/items/${item.id}/patterns`;
  const results = rules ? patternResults(item.attributes, candidates, rules, lists) : null;

  return (
    <>
      <ScreenHeader
        leading={
          <ButtonLink href={`/items/${item.id}`} variant="quiet" className="-ml-2">
            ‹ Fabric
          </ButtonLink>
        }
      />
      <div>
        <h1 className="text-title">Patterns for this fabric</h1>
        <p className="text-small text-muted">{title}</p>
      </div>
      {!results ? (
        <p>Matching isn&rsquo;t set up for this kind of fabric.</p>
      ) : (
        <section className="flex flex-col gap-3">
          <p className="text-caption text-subtle">
            Each pattern is checked for every view and size. To check the sizes you&rsquo;re making, open the pattern and tap
            Match with my stash.
          </p>
          {results.match.length + results.possible.length === 0 && (
            <p className="text-small">No pattern in your stash suggests a fabric like this one.</p>
          )}
          <MatchGroup title="Match" rows={results.match} backHref={backHref} />
          <MatchGroup title="Possible match" rows={results.possible} backHref={backHref} />
          <Unclear
            rows={results.unclear}
            what={["pattern", "patterns"]}
            hint="Add this fabric's type, fiber, or construction to check these."
            backHref={backHref}
          />
          <LeftOut rows={results.leftOut} what={["pattern doesn't", "patterns don't"]} backHref={backHref} />
          {results.noAdvice.length > 0 && (
            <details className="text-small">
              <summary className="cursor-pointer text-muted">
                {results.noAdvice.length} {results.noAdvice.length === 1 ? "pattern has" : "patterns have"} no fabric
                suggestions saved
              </summary>
              <ul className="mt-2 flex flex-col">
                {results.noAdvice.map((p) => (
                  <li key={p.id} className="border-t border-line-soft py-2">
                    <Link href={`/items/${p.id}?from=${encodeURIComponent(backHref)}`} className="underline">
                      {p.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </>
  );
}
