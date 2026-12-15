"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { ErrorText } from "@/components/Field";
import { PhotoTile } from "@/components/PhotoTile";
import { createClient } from "@/lib/supabase/client";
import { removeProjectItem } from "./projects";

/** A row in a project: a stash item with its photo and link, or a planned one. */
export type ProjectItemRow =
  | { id: string; kind: "stash"; itemId: string; href: string; patternChoices?: { href: string; text: string } | null; title: string; typeLabel: string; status: string | null; thumbnailUrl: string | null }
  | { id: string; kind: "planned"; title: string; typeLabel: string | null };

/** What's in a project. Each can be removed from the project; a stash item stays in the stash. */
export function ProjectItems({ rows }: { rows: ProjectItemRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(id: string) {
    setBusy(id);
    setError(null);
    try {
      await removeProjectItem(createClient(), id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The item wasn't removed from the project.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col px-3 py-2">
            <div className="flex items-center gap-3">
            {row.kind === "stash" ? (
              <Link href={row.href} className="flex min-h-tap min-w-0 flex-1 items-center gap-3">
                <span className="w-12 shrink-0">
                  <PhotoTile src={row.thumbnailUrl} alt="" corners="small" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-body">{row.title}</span>
                  <span className="block text-small text-muted">
                    {[row.typeLabel, row.status].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </Link>
            ) : (
              <span className="flex min-h-tap min-w-0 flex-1 items-center gap-3">
                <span className="flex aspect-square w-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-line text-caption text-subtle">
                  To buy
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-body">{row.title}</span>
                  <span className="block text-small text-muted">{[row.typeLabel, "Not in your stash yet"].filter(Boolean).join(" · ")}</span>
                </span>
              </span>
            )}
            <Button variant="quiet" size="small" onClick={() => void remove(row.id)} disabled={busy !== null} aria-label={`Remove ${row.title} from the project`}>
              {busy === row.id ? "…" : "Remove"}
            </Button>
            </div>
            {/* A pattern's person and sizes for this project (PROJ-12, PROJ-13). */}
            {row.kind === "stash" && row.patternChoices && (
              <Link href={row.patternChoices.href} className="ml-15 flex min-h-tap items-center justify-between gap-2 text-small">
                <span className="min-w-0">
                  <span className="block text-muted">Person and sizes</span>
                  <span className="block truncate underline">{row.patternChoices.text}</span>
                </span>
                <span aria-hidden className="text-muted">
                  ›
                </span>
              </Link>
            )}
            {/* The fabric in the stash for it (MATCH-1, MATCH-8). */}
            {row.kind === "stash" && row.patternChoices && (
              <Link href={`${row.patternChoices.href}/match`} className="ml-15 flex min-h-tap items-center justify-between gap-2 text-small">
                <span className="underline">Match with my stash</span>
                <span aria-hidden className="text-muted">
                  ›
                </span>
              </Link>
            )}
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
