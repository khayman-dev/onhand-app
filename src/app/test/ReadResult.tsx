import type { ReactNode } from "react";
import { PatternCharts } from "@/components/PatternCharts";
import type { SleeveProposal, WebsiteProposal } from "@/core/ai";
import type { Lists } from "@/core/attributes/types";

export type Result = { proposal: SleeveProposal | WebsiteProposal; lists: Lists; seconds: number };

/**
 * Details first, then views, fabric recommendations, and notions, since
 * the fabric advice matters before the amounts, then the charts.
 */
export function ReadResult({ result }: { result: Result }) {
  const { proposal, lists } = result;
  const { charts } = proposal;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <p className="text-small text-subtle">Read in {result.seconds} seconds.</p>

      {"pagesRead" in proposal && (
        <Block title="Pages read">
          <ul className="list-disc break-all pl-5">{proposal.pagesRead.map((u) => <li key={u}>{u}</li>)}</ul>
        </Block>
      )}

      {"imagesRead" in proposal && proposal.imagesRead.length > 0 && (
        <Block title="Chart pictures read">
          <ul className="list-disc break-all pl-5">{proposal.imagesRead.map((u) => <li key={u}>{u}</li>)}</ul>
        </Block>
      )}

      {proposal.toCheck.length > 0 && (
        <Block title="Needs checking">
          <ul className="list-disc pl-5">{proposal.toCheck.map((u) => <li key={u}>{u}</li>)}</ul>
        </Block>
      )}

      <Block title="Details">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {proposal.values.map((v) => (
            <div key={v.key} className="contents">
              <dt className="text-muted">{v.label}</dt>
              <dd>{v.text}</dd>
            </div>
          ))}
        </dl>
        {proposal.notes && <p className="mt-2">Notes: {proposal.notes}</p>}
      </Block>

      <PatternCharts charts={charts} lists={lists} />
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="text-section">{title}</h2>
      {children}
    </section>
  );
}
