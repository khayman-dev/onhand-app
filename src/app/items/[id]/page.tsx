import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { PatternCharts } from "@/components/PatternCharts";
import { brand } from "@/config/brand";
import { chartsFromAttributes } from "@/core/capture/patternRead";
import { itemTitle } from "@/core/items/title";
import { getAttributeDefinitions, getLists } from "@/core/attributes/load";
import { formatAttribute } from "@/core/attributes/values";
import { getItemTypes } from "@/core/capture/itemTypes";
import { backAddress } from "@/core/items/backAddress";
import { getItem } from "@/core/items/browse";
import { formatDateAcquired } from "@/core/items/dates";
import { createClient } from "@/lib/supabase/server";
import { SavedSpotCheck } from "./SavedSpotCheck";
import { WaitingDescription } from "./WaitingDescription";

/** What each chart mark says under its heading (decision 0014). */
const markNotes = {
  not_checked: "Saved as read, not checked yet.",
  spot_checked: "Spot-checked.",
  checked: "Checked against the sleeve.",
} as const;

export const metadata: Metadata = {
  title: `Item · ${brand.displayName}`,
};

/** One item and all its photos. Read-only until item edit arrives. */
export default function ItemPage({ params, searchParams }: PageProps<"/items/[id]">) {
  return (
    <Screen>
      <Suspense
        fallback={
          <>
            <ScreenHeader leading={<BackLink from={null} />} />
            <p className="text-subtle">Loading…</p>
          </>
        }
      >
        <ItemDetailView params={params} searchParams={searchParams} />
      </Suspense>
    </Screen>
  );
}

/**
 * Back to the stash, or to the screen the item was opened from, such as a
 * project, when it passes its own address in `from`.
 */
function BackLink({ from }: { from: string | null }) {
  return (
    <ButtonLink href={from ?? "/items"} variant="quiet" className="-ml-2">
      {from ? "‹ Back" : "‹ Stash"}
    </ButtonLink>
  );
}

async function ItemDetailView({
  params,
  searchParams,
}: {
  params: PageProps<"/items/[id]">["params"];
  searchParams: PageProps<"/items/[id]">["searchParams"];
}) {
  const { id } = await params;
  const from = backAddress((await searchParams).from);
  const supabase = await createClient();
  const [item, itemTypes, registry] = await Promise.all([
    getItem(supabase, id),
    getItemTypes(supabase),
    loadRegistry(supabase),
  ]);
  if (!item) notFound();

  const type = itemTypes.find((t) => t.id === item.itemTypeId);
  // The registry decides how a status shows. With the add-on off,
  // allocated shows as available (MOD-5).
  const status = registry.displayStatus(item.status);
  const added = new Date(item.createdAt).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const definitions = type ? await getAttributeDefinitions(supabase, type.id) : [];
  const lists = await getLists(
    supabase,
    [
      ...new Set(
        definitions.flatMap((d) => [
          ...(d.listKey ? [d.listKey] : []),
          ...(typeof d.config.measurement_type_list === "string" ? [d.config.measurement_type_list] : []),
        ]),
      ),
    ],
    item.collectionTypeId,
  );
  // A pattern's views, fabric advice, notions, and charts, shown like the sleeve.
  const patternCharts = chartsFromAttributes(item.attributes);
  const title = itemTitle(item, type?.label ?? "item", definitions, lists);
  const attributeRows: [string, string | null, string | null][] = definitions.map((d) => {
    const shown = formatAttribute(d, item.attributes[d.key], lists);
    const raw = item.attributes[d.key];
    return [d.label, shown, d.dataType === "url" && typeof raw === "string" ? raw : null];
  });

  const actions = type ? registry.itemActions(type.key, item.collectionTypeId) : [];
  const acquired = formatDateAcquired(item.dateAcquired, item.dateAcquiredPrecision);
  const rows: [string, string | null, string | null][] = [
    ...attributeRows,
    ["Location", item.storageLocation, null],
    ["Acquired", acquired, null],
    ["Remaining", item.remainingText, null],
  ];

  const panels = registry.itemDetailPanels();

  return (
    <>
    <ScreenHeader leading={<BackLink from={from} />} />
    <article className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-title">{title}</h1>
          <p className="text-small text-subtle">
            {/* The type is left out when the title is just the type, such as "Fabric". */}
            {type && title !== type.label && `${type.label} · `}
            {status.label} · Added {added}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {/* Whole charts are edited on a computer only (product owner, 2026-11-29). */}
          {patternCharts && Object.keys(patternCharts.marks).length > 0 && (
            <div className="hidden md:block">
              <ButtonLink href={`/items/${item.id}/charts`} variant="secondary">
                Edit charts
              </ButtonLink>
            </div>
          )}
          <ButtonLink href={`/items/${item.id}/edit`} variant="secondary">
            Edit
          </ButtonLink>
        </div>
      </div>

      {/* A recording that couldn't be processed when the item was saved (VOICE-8). */}
      <WaitingDescription
        itemId={item.id}
        itemTypeId={item.itemTypeId}
        collectionTypeId={item.collectionTypeId}
        attributes={item.attributes}
        notes={item.notes}
      />

      {/* One list, so every row lines up: the type's details, then where and when. */}
      {rows.some(([, v]) => v) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {rows.map(([label, value, href]) =>
            value ? (
              <div key={label} className="contents">
                <dt className="text-small leading-6 text-subtle">{label}</dt>
                <dd className="min-w-0 break-words">
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
                      {value}
                    </a>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            ) : null,
          )}
        </dl>
      )}
      {item.notes && <p className="whitespace-pre-line">{item.notes}</p>}

      {/* Actions add-ons offer for this type, such as sizes for a person on a pattern. None in the core. */}
      {actions.length > 0 && (
        <div className="flex flex-col gap-2">
          {actions.map((a) => (
            <ButtonLink key={a.key} href={a.href(item.id)} variant="secondary" fullWidth>
              {a.label}
            </ButtonLink>
          ))}
        </div>
      )}

      {/* What add-ons show about this item, such as the projects it's in. None in the core. */}
      {panels.map((panel) => (
        <panel.component key={panel.key} itemId={item.id} />
      ))}

      {patternCharts && (
        <>
          {/* Charts saved as read can be spot-checked here (decision 0014). */}
          <SavedSpotCheck
            itemId={item.id}
            attributes={item.attributes}
            charts={patternCharts.charts}
            unchecked={patternCharts.unchecked}
            lists={lists}
            photos={item.photos.flatMap((p) => (p.url ? [p.url] : []))}
          />
          <PatternCharts
            charts={patternCharts.charts}
            lists={lists}
            chartNotes={Object.fromEntries(
              Object.entries(patternCharts.marks).map(([key, mark]) => [key, markNotes[mark]]),
            )}
          />
          {Object.keys(patternCharts.marks).length > 0 && (
            <p className="text-small text-subtle md:hidden">To edit the whole charts, open this pattern on a computer.</p>
          )}
        </>
      )}

      {/* The text of what was said, kept with the item. There's no audio to play (VOICE-6). */}
      {item.spokenDescriptions.length > 0 && (
        <section>
          <h2 className="text-label text-muted">What you said</h2>
          {item.spokenDescriptions.map((d) => (
            <p key={d.createdAt} className="mt-1 text-body text-muted">
              &ldquo;{d.text}&rdquo;
            </p>
          ))}
        </section>
      )}

      {item.photos.length > 0 ? (
        <div className="flex flex-col gap-2">
          {item.photos.map((photo, index) =>
            photo.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={photo.id}
                src={photo.url}
                alt={`Photo ${index + 1} of ${item.photos.length}`}
                width={photo.width ?? undefined}
                height={photo.height ?? undefined}
                className="h-auto w-full rounded-xl bg-surface"
              />
            ) : null,
          )}
        </div>
      ) : (
        <p className="text-subtle">No photos.</p>
      )}

    </article>
    </>
  );
}
