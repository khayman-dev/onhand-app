import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { listPeople } from "@/modules/projects/people/people";
import { listAllCurrentMeasurements } from "@/modules/projects/sizes/load";
import { loadPatternSizes } from "@/modules/projects/sizes/patternProps";
import { SizeSuggestions } from "@/modules/projects/sizes/SizeSuggestions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Sizes · ${brand.displayName}`,
};

/** Sizes suggested for a person from a pattern's body measurement chart (SIZE-1 to SIZE-3). */
export default function PatternSizesPage({ params }: PageProps<"/items/[id]/sizes">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <PatternSizes params={params} />
      </Suspense>
    </Screen>
  );
}

async function PatternSizes({ params }: { params: PageProps<"/items/[id]/sizes">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  const offeredFor = await requireProjectsAddon(supabase);
  // Only for patterns in collection types with matching and size rules (MOD-3).
  const pattern = await loadPatternSizes(supabase, id, offeredFor);
  if (!pattern) notFound();
  const [people, measurements] = await Promise.all([listPeople(supabase), listAllCurrentMeasurements(supabase)]);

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
        <h1 className="text-title">Sizes for a person</h1>
        <p className="text-small text-muted">{pattern.title}</p>
      </div>
      {pattern.rules ? (
        <SizeSuggestions
          {...pattern.props}
          rules={pattern.rules}
          people={people.map((p) => ({ id: p.id, name: p.name }))}
          measurements={measurements}
        />
      ) : (
        <p>Size suggestions aren&rsquo;t set up for this kind of pattern.</p>
      )}
    </>
  );
}
