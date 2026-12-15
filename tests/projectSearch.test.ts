import { describe, expect, it } from "vitest";
import { normalize } from "@/core/search/search";
import {
  emptyProjectFilters,
  projectPeople,
  projectYears,
  searchProjects,
  workedOnIn,
  type SearchableProject,
} from "@/modules/projects/projects/search";

// Searching and filtering projects by status, item, person, and date (PROJ-10). Sample data only (OSS-3).

const project = (name: string, extra: Partial<SearchableProject> = {}): SearchableProject => ({
  id: name,
  name,
  status: "draft",
  notes: null,
  createdAt: "2026-03-01T00:00:00Z",
  updatedAt: "2026-03-01T00:00:00Z",
  itemCount: 0,
  thumbnailUrl: null,
  itemNames: [],
  itemText: "",
  people: [],
  ...extra,
});

const alex = { id: "p1", name: "Alex" };
const sam = { id: "p2", name: "Sam" };
const projects = [
  project("Summer dress", { status: "completed", itemNames: ["Cotton lawn fabric"], itemText: normalize("Fabric Cotton Lawn Navy"), people: [alex], createdAt: "2025-05-01T00:00:00Z", updatedAt: "2025-08-01T00:00:00Z" }),
  project("Wool coat", { status: "in_progress", notes: "Lined with silk", itemNames: ["Tweed fabric", "Buttons to buy"], people: [sam], createdAt: "2025-11-01T00:00:00Z", updatedAt: "2026-02-01T00:00:00Z" }),
  project("Pajamas", { status: "on_hold", people: [alex, sam] }),
];
const names = (r: SearchableProject[]) => r.map((p) => p.name);

describe("searching projects (PROJ-10)", () => {
  it("shows every project with no words and no filters", () => {
    expect(names(searchProjects(projects, "", emptyProjectFilters))).toEqual(["Summer dress", "Wool coat", "Pajamas"]);
  });

  it("matches the name, notes, status, items, and people, every word", () => {
    expect(names(searchProjects(projects, "coat", emptyProjectFilters))).toEqual(["Wool coat"]);
    expect(names(searchProjects(projects, "silk", emptyProjectFilters))).toEqual(["Wool coat"]);
    expect(names(searchProjects(projects, "on hold", emptyProjectFilters))).toEqual(["Pajamas"]);
    expect(names(searchProjects(projects, "buttons", emptyProjectFilters))).toEqual(["Wool coat"]);
    expect(names(searchProjects(projects, "alex", emptyProjectFilters))).toEqual(["Summer dress", "Pajamas"]);
    expect(names(searchProjects(projects, "alex dress", emptyProjectFilters))).toEqual(["Summer dress"]);
  });

  it("finds a project by its stash items' details, such as color", () => {
    expect(names(searchProjects(projects, "navy", emptyProjectFilters))).toEqual(["Summer dress"]);
  });

  it("filters by status, with none chosen showing every status", () => {
    expect(names(searchProjects(projects, "", { ...emptyProjectFilters, statuses: ["completed", "on_hold"] }))).toEqual(["Summer dress", "Pajamas"]);
  });

  it("filters by the person a project's patterns are for", () => {
    expect(names(searchProjects(projects, "", { ...emptyProjectFilters, personId: "p2" }))).toEqual(["Wool coat", "Pajamas"]);
    expect(projectPeople(projects)).toEqual([alex, sam]);
  });

  it("filters by a year the project was worked on, from when it was added to when it was last changed", () => {
    expect(names(searchProjects(projects, "", { ...emptyProjectFilters, year: 2025 }))).toEqual(["Summer dress", "Wool coat"]);
    expect(names(searchProjects(projects, "", { ...emptyProjectFilters, year: 2026 }))).toEqual(["Wool coat", "Pajamas"]);
    expect(workedOnIn({ createdAt: "2024-12-01", updatedAt: "2026-01-02" }, 2025)).toBe(true);
    expect(projectYears(projects)).toEqual([2026, 2025]);
  });
});
