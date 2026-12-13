"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/Button";
import { ErrorText, Field, TextInput } from "@/components/Field";
import type { WebsiteLink } from "@/core/ai/findPatternWebsite";
import { findWebsite, type WebsiteSearch } from "@/core/capture/findWebsite";

/** A pattern's brand, name, and number in; the proposed website pages out. Nothing is saved. */
export function FindTest() {
  const [brand, setBrand] = useState("");
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [state, setState] = useState<"idle" | "searching">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [search, setSearch] = useState<WebsiteSearch | null>(null);

  async function find() {
    setState("searching");
    setMessage(null);
    setSearch(null);
    const blank = (s: string) => s.trim() || null;
    const outcome = await findWebsite({ brand: blank(brand), name: blank(name), number: blank(number) });
    if (outcome.ok) setSearch(outcome.search);
    else setMessage(outcome.failure.message);
    setState("idle");
  }

  const ready = brand.trim() !== "" && (name.trim() !== "" || number.trim() !== "");
  const proposal = search?.proposal;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section className="flex flex-col gap-3">
        <Field label="Brand" htmlFor="pattern-brand">
          <TextInput id="pattern-brand" autoComplete="off" placeholder="Seamwork" value={brand} onChange={(e) => setBrand(e.target.value)} />
        </Field>
        <Field label="Pattern name" htmlFor="pattern-name">
          <TextInput id="pattern-name" autoComplete="off" placeholder="Hansie" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Pattern number" htmlFor="pattern-number">
          <TextInput id="pattern-number" autoComplete="off" placeholder="3185" value={number} onChange={(e) => setNumber(e.target.value)} />
        </Field>
        <Button onClick={find} disabled={!ready || state === "searching"}>
          {state === "searching" ? "Searching…" : "Find the website"}
        </Button>
        <ErrorText>{message}</ErrorText>
      </section>

      {proposal && search && (
        <section className="flex flex-col gap-4">
          <p className="text-small text-subtle">
            Searched for &ldquo;{proposal.searchedFor}&rdquo; in {search.seconds} seconds.
          </p>
          {proposal.link ? (
            <>
              <h2 className="text-section">Proposed page</h2>
              <LinkCard link={proposal.link} />
            </>
          ) : (
            <p>No page was found for this pattern.</p>
          )}
          {proposal.others.length > 0 && (
            <>
              <h2 className="text-section">Other pages it might be</h2>
              {proposal.others.map((l) => (
                <LinkCard key={l.url} link={l} />
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function LinkCard({ link }: { link: WebsiteLink }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg bg-surface p-3">
      {link.title && <p className="font-medium">{link.title}</p>}
      <p className="break-all text-small text-muted">{link.url}</p>
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={link.url} target="_blank" rel="noreferrer" variant="secondary" size="small">
          Open the page
        </ButtonLink>
        <ButtonLink href={`/test/website?url=${encodeURIComponent(link.url)}`} variant="secondary" size="small">
          Read it on the website test
        </ButtonLink>
      </div>
    </div>
  );
}
