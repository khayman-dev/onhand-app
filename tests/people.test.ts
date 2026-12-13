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
