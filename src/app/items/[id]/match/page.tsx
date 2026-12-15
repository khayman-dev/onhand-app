import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { loadPatternMatch } from "@/modules/projects/match/load";
import { PatternStashMatch } from "@/modules/projects/match/PatternStashMatch";
import { listPeople } from "@/modules/projects/people/people";
import { listAllCurrentMeasurements } from "@/modules/projects/sizes/load";
import { loadPatternSizes } from "@/modules/projects/sizes/patternProps";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `From your stash · ${brand.displayName}`,
};

/**
 * The fabric in the stash for a pattern, for a person's suggested sizes or
 * the sizes chosen (MATCH-1, MATCH-5 to MATCH-8).
 */
export default function PatternMatchPage({ params }: PageProps<"/items/[id]/match">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <PatternMatch params={params} />
      </Suspense>
    </Screen>
  );
}

async function PatternMatch({ params }: { params: PageProps<"/items/[id]/match">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  const offeredFor = await requireProjectsAddon(supabase);
  // Only for patterns in collection types with matching and size rules (MOD-3).
  const pattern = await loadPatternSizes(supabase, id, offeredFor);
  if (!pattern) notFound();
  const [itemTypes, registry, people, measurements] = await Promise.all([
    getItemTypes(supabase),
    loadRegistry(supabase),
    listPeople(supabase),
    listAllCurrentMeasurements(supabase),
  ]);
  const match = await loadPatternMatch(supabase, pattern.item, itemTypes, (s) => registry.displayStatus(s).value);
  const rules = match.rules;

  return (
    <>
      <ScreenHeader
        leading={
          <ButtonLink href={`/items/${pattern.item.id}`} variant="quiet" className="-ml-2">
            ‹ Pattern
          </ButtonLink>
        }
      />
      <div>
        <h1 className="text-title">From your stash</h1>
        <p className="text-small text-muted">{pattern.title}</p>
      </div>
      {rules ? (
        <PatternStashMatch
          pattern={pattern.props}
          sizeRules={pattern.rules}
          people={people.map((p) => ({ id: p.id, name: p.name }))}
          measurements={measurements}
          match={{ ...match, rules }}
          backHref={`/items/${pattern.item.id}/match`}
        />
      ) : (
        <p>Matching isn&rsquo;t set up for this kind of pattern.</p>
      )}
    </>
  );
}
