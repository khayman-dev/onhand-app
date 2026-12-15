"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { PhotoTile } from "@/components/PhotoTile";
import type { Reason } from "@/modules/projects/rules/match";
import type { Candidate } from "./results";

/** Items that don't fit: counted, and opened to see why (MATCH-5). `what` is the singular and plural wording. */
export function LeftOut({
  rows,
  what,
  backHref,
  linked = true,
}: {
  rows: { item: Candidate; match: { reasons: Reason[] }; note?: string | null }[];
  what: [string, string];
  backHref: string;
  linked?: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <details className="text-small">
      <summary className="cursor-pointer text-muted">
        {rows.length} {rows.length === 1 ? what[0] : what[1]} fit
      </summary>
      <div className="mt-2">
        <MatchGroup title={null} rows={rows} backHref={backHref} linked={linked} />
      </div>
    </details>
  );
}

/**
 * Items with too few details to tell, with nothing that fits and nothing
 * that conflicts: counted, and opened to see what's blank.
 */
export function Unclear({
  rows,
  what,
  hint,
  backHref,
  linked = true,
}: {
  rows: { item: Candidate; match: { reasons: Reason[] }; note?: string | null }[];
  what: [string, string];
  /** What to add to tell, such as the fabric type. */
  hint: string;
  backHref: string;
  linked?: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <details className="text-small">
      <summary className="cursor-pointer text-muted">
        {rows.length} {rows.length === 1 ? what[0] : what[1]}: not enough details to tell
      </summary>
      <p className="mt-1 text-caption text-subtle">{hint}</p>
      <div className="mt-2">
        <MatchGroup title={null} rows={rows} backHref={backHref} linked={linked} />
      </div>
    </details>
  );
}

/** One group of results, such as Match, with what was checked for each item. */
export function MatchGroup({
  title,
  rows,
  backHref,
  small = false,
  linked = true,
}: {
  title: string | null;
  /** A smaller title, for groups under a heading of their own, such as one notion. */
  small?: boolean;
  rows: { item: Candidate; match: { reasons: Reason[] }; note?: string | null }[];
  backHref: string;
  /**
   * Whether each item opens its page. Off on Add an item, where leaving
   * would lose the item not saved yet (MATCH-4).
   */
  linked?: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {title &&
        (small ? (
          <p className="text-small text-muted">{title}</p>
        ) : (
          <h3 className="text-body font-semibold">
            {title} <span className="font-normal text-muted">({rows.length})</span>
          </h3>
        ))}
      <ul className="flex flex-col">
        {rows.map(({ item, match, note }) => (
          <li key={item.id} className="border-t border-line-soft py-2">
            <Row href={linked ? `/items/${item.id}?from=${encodeURIComponent(backHref)}` : null}>
              <span className="w-12 shrink-0">
                <PhotoTile src={item.thumbnailUrl} alt="" corners="small" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body">
                  {item.title}
                  {item.status === "allocated" && <span className="text-small text-muted"> · Allocated</span>}
                </span>
                {note && <span className="block text-small text-muted">{note}</span>}
                <ReasonList reasons={match.reasons} />
              </span>
            </Row>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** An item's row: a link to its page, or plain when there's nowhere to go. */
function Row({ href, children }: { href: string | null; children: ReactNode }) {
  return href ? (
    <Link href={href} className="flex gap-3">
      {children}
    </Link>
  ) : (
    <div className="flex gap-3">{children}</div>
  );
}

const mark: Record<Reason["status"], string> = { met: "✓", blank: "?", unsure: "?", short: "!", conflict: "✗" };

/** What was checked, problems first. */
function ReasonList({ reasons }: { reasons: Reason[] }) {
  const sorted = [...reasons].sort((a, b) => Number(a.status === "met") - Number(b.status === "met"));
  return (
    <ul className="mt-0.5 flex flex-col text-small">
      {sorted.map((r, i) => (
        <li key={i} className={`flex gap-1.5 ${r.status === "met" ? "text-muted" : ""}`}>
          <span aria-hidden className="w-3 shrink-0 text-center">
            {mark[r.status]}
          </span>
          <span>{r.text}</span>
        </li>
      ))}
    </ul>
  );
}
