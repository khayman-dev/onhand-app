import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptyPersonForm, personForm, validatePersonForm } from "@/modules/projects/people/people";

// The people you sew for (MEAS-1). Sample data only (OSS-3).

describe("validatePersonForm", () => {
  it("needs a name", () => {
    expect(validatePersonForm(emptyPersonForm)).toEqual({ ok: false, errors: { name: "Enter a name." } });
    expect(validatePersonForm({ ...emptyPersonForm, name: "   " })).toEqual({ ok: false, errors: { name: "Enter a name." } });
  });

  it("trims the fields and leaves blank ones out", () => {
    expect(validatePersonForm({ name: " Sample Person ", relationship: "", notes: "  " })).toEqual({
      ok: true,
      person: { name: "Sample Person", relationship: null, notes: null },
    });
    expect(validatePersonForm({ name: "Sample Child", relationship: "child", notes: "Likes pockets" })).toEqual({
      ok: true,
      person: { name: "Sample Child", relationship: "child", notes: "Likes pockets" },
    });
  });

  it("fills the form from a saved person", () => {
    expect(personForm({ id: "1", name: "Sample Person", relationship: null, notes: null })).toEqual({
      name: "Sample Person",
      relationship: "",
      notes: "",
    });
  });
});

describe("one name per person", () => {
  const form = { name: "  kim ", relationship: "", notes: "" };

  it("refuses a name another person already has, ignoring spaces and capitals", () => {
    expect(validatePersonForm(form, ["Kim", "Ana"])).toEqual({
      ok: false,
      errors: { name: "You already have someone called kim. Use a different name, such as adding an initial." },
    });
    expect(validatePersonForm({ ...form, name: "Kim  H" }, ["kim h"]).ok).toBe(false);
  });

  it("allows a name no one else has, such as with an initial", () => {
    expect(validatePersonForm({ ...form, name: "Kim  H." }, ["Kim"])).toMatchObject({ ok: true, person: { name: "Kim H." } });
  });

  it("the database rule ignores capitals and spaces at the ends too", () => {
    const sql = readFileSync("supabase/migrations-projects/20261214020000_people_unique_names.sql", "utf8");
    expect(sql).toMatch(/on public\.people \(user_id, lower\(btrim\(name\)\)\)/);
  });
});
