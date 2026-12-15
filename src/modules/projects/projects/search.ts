import { matchesQuery, normalize } from "@/core/search/search";
import { statusLabel, type ProjectSummary } from "./projects";

/**
 * Searching and filtering projects by status, item, person, and date
 * (PROJ-10). Runs on the phone over the loaded projects, so results change
 * as you type, as stash search does (SRCH-1).
 */

/** A project as search sees it: the list's summary, plus what's in it and who it's for. */
export type SearchableProject = ProjectSummary & {
  /** The names of what's in it: stash items' titles and planned items' names. */
  itemNames: string[];
  /** Everything a word can match on its stash items, such as fiber and color, already normalized. */
  itemText: string;
  /** The people its patterns are for. */
  people: { id: string; name: string }[];
};

export type ProjectFilters = {
  /** None chosen means every status. */
  statuses: string[];
  personId: string | null;
  /** A year the project was worked on: started by its end and last changed in it or after. */
  year: number | null;
};

export const emptyProjectFilters: ProjectFilters = { statuses: [], personId: null, year: null };

/** Everything a word can match: name, notes, status, items, and people. */
export function projectText(p: SearchableProject): string {
  return normalize([p.name, p.notes, statusLabel(p.status), ...p.itemNames, ...p.people.map((x) => x.name)].filter(Boolean).join(" ")) + " " + p.itemText;
}

const yearOf = (iso: string) => Number(iso.slice(0, 4));

/** Whether a project was worked on in a year: started by the end of it, and changed in it or later. */
export function workedOnIn(p: Pick<SearchableProject, "createdAt" | "updatedAt">, year: number): boolean {
  return yearOf(p.createdAt) <= year && yearOf(p.updatedAt) >= year;
}

export function matchesProjectFilters(p: SearchableProject, filters: ProjectFilters): boolean {
  if (filters.statuses.length > 0 && !filters.statuses.includes(p.status)) return false;
  if (filters.personId && !p.people.some((x) => x.id === filters.personId)) return false;
  if (filters.year !== null && !workedOnIn(p, filters.year)) return false;
  return true;
}

/** The projects that match the words and the filters, in the order given. */
export function searchProjects(projects: readonly SearchableProject[], query: string, filters: ProjectFilters): SearchableProject[] {
  return projects.filter((p) => matchesProjectFilters(p, filters) && matchesQuery(projectText(p), query));
}

/** The years projects were worked on, newest first, for the date filter. */
export function projectYears(projects: readonly Pick<SearchableProject, "createdAt" | "updatedAt">[]): number[] {
  const years = new Set<number>();
  for (const p of projects) for (let y = yearOf(p.createdAt); y <= yearOf(p.updatedAt); y++) years.add(y);
  return [...years].sort((a, b) => b - a);
}

/** The people any project is for, by name, for the person filter. */
export function projectPeople(projects: readonly SearchableProject[]): { id: string; name: string }[] {
  const byId = new Map<string, string>();
  for (const p of projects) for (const x of p.people) byId.set(x.id, x.name);
  return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}
