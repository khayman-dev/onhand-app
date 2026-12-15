"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { Select, TextInput, labelClass } from "@/components/Field";
import { PhotoTile } from "@/components/PhotoTile";
import { projectStatuses, statusLabel } from "./projects";
import { emptyProjectFilters, projectPeople, projectYears, searchProjects, type ProjectFilters, type SearchableProject } from "./search";

const heading = labelClass + " mb-2";

/**
 * The projects list, with search and filters by status, item, person, and
 * date (PROJ-10). Words match a project's name, notes, status, the items in
 * it and their details, and the people its patterns are for.
 */
export function ProjectBrowser({ projects }: { projects: SearchableProject[] }) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ProjectFilters>(emptyProjectFilters);
  const [showFilters, setShowFilters] = useState(false);

  const results = useMemo(() => searchProjects(projects, query, filters), [projects, query, filters]);
  const people = useMemo(() => projectPeople(projects), [projects]);
  const years = useMemo(() => projectYears(projects), [projects]);

  const set = (changes: Partial<ProjectFilters>) => setFilters((f) => ({ ...f, ...changes }));
  const filterCount = (filters.statuses.length > 0 ? 1 : 0) + (filters.personId ? 1 : 0) + (filters.year !== null ? 1 : 0);
  const searching = query.trim() !== "" || filterCount > 0;

  function clearAll() {
    setQuery("");
    setFilters(emptyProjectFilters);
  }

  return (
    <>
      <TextInput
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search, such as summer dress or linen"
        aria-label="Search your projects"
        enterKeyHint="search"
      />

      <div>
        <Button variant="secondary" size="small" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          Filters{filterCount > 0 ? ` (${filterCount})` : ""} {showFilters ? "▴" : "▾"}
        </Button>
      </div>

      {showFilters && (
        <section aria-label="Filters" className="flex flex-col gap-5 rounded-xl border border-line-soft p-4">
          <div>
            <h2 className={heading}>Status</h2>
            <div className="flex flex-wrap gap-2">
              {projectStatuses.map((s) => {
                const on = filters.statuses.includes(s.value);
                return (
                  <Chip
                    key={s.value}
                    selected={on}
                    onClick={() => set({ statuses: on ? filters.statuses.filter((x) => x !== s.value) : [...filters.statuses, s.value] })}
                  >
                    {s.label}
                  </Chip>
                );
              })}
            </div>
            <p className="mt-1 text-caption text-subtle">None chosen shows every status.</p>
          </div>

          <div>
            <label htmlFor="filter-person" className={heading + " block"}>
              Who it&rsquo;s for
            </label>
            {people.length === 0 ? (
              <p className="text-small text-subtle">No project has a pattern for a person yet.</p>
            ) : (
              <Select id="filter-person" value={filters.personId ?? ""} onChange={(e) => set({ personId: e.target.value || null })}>
                <option value="">Anyone</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </div>

          <div>
            <label htmlFor="filter-year" className={heading + " block"}>
              Worked on in
            </label>
            <Select id="filter-year" value={filters.year ?? ""} onChange={(e) => set({ year: e.target.value === "" ? null : Number(e.target.value) })}>
              <option value="">Any time</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-caption text-subtle">From when a project was added to when it was last changed.</p>
          </div>
        </section>
      )}

      <div className="flex min-h-tap items-center justify-between text-small text-subtle">
        <p>{results.length === 1 ? "1 project" : `${results.length} projects`}</p>
        {searching && (
          <Button variant="quiet" size="small" onClick={clearAll} className="-mr-1">
            Clear search and filters
          </Button>
        )}
      </div>

      {results.length === 0 ? (
        <p className="text-muted">No project matches.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {results.map((p) => (
            <li key={p.id}>
              <Link href={`/projects/${p.id}`} className="flex min-h-tap items-center gap-3 px-3 py-2">
                <span className="w-12 shrink-0">
                  <PhotoTile src={p.thumbnailUrl} alt="" corners="small" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{p.name}</span>
                  <span className="block text-small text-muted">
                    {p.itemCount === 0 ? "Nothing in it yet" : `${p.itemCount} ${p.itemCount === 1 ? "item" : "items"}`}
                    {p.people.length > 0 && ` · For ${p.people.map((x) => x.name).join(", ")}`}
                  </span>
                </span>
                <span className="shrink-0 text-small text-muted">{statusLabel(p.status)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
