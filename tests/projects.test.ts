import { describe, expect, it } from "vitest";
import { emptyProjectForm, plannedName, projectStatuses, statusLabel, validateProjectForm } from "@/modules/projects/projects/projects";
import { photoDescription, projectPhotoPaths } from "@/modules/projects/projects/photos";

// Projects and what's in them (PROJ-1 to PROJ-4). Sample data only (OSS-3).

describe("validateProjectForm", () => {
  it("needs a name", () => {
    const error = { ok: false, errors: { name: "Enter a name, such as Summer dress." } };
    expect(validateProjectForm(emptyProjectForm)).toEqual(error);
    expect(validateProjectForm({ ...emptyProjectForm, name: "   " })).toEqual(error);
  });

  it("tidies the name and leaves blank notes out", () => {
    expect(validateProjectForm({ name: "  Summer   dress ", status: "draft", notes: "  " })).toEqual({
      ok: true,
      project: { name: "Summer dress", status: "draft", notes: null },
    });
    expect(validateProjectForm({ name: "Linen shirt", status: "in_progress", notes: " For the trip " })).toEqual({
      ok: true,
      project: { name: "Linen shirt", status: "in_progress", notes: "For the trip" },
    });
  });

  it("refuses a status the app doesn't have", () => {
    expect(validateProjectForm({ name: "Sample", status: "lost" as never, notes: "" })).toEqual({ ok: false, errors: { form: "Choose a status." } });
  });
});

describe("statuses", () => {
  it("has the five project statuses, in order (PROJ-6 to PROJ-9)", () => {
    expect(projectStatuses.map((s) => s.label)).toEqual(["Draft", "In progress", "On hold", "Completed", "Abandoned"]);
    expect(statusLabel("on_hold")).toBe("On hold");
  });
});

describe("plannedName", () => {
  it("needs something typed, and tidies the spaces (PROJ-4)", () => {
    expect(plannedName("  ")).toBeNull();
    expect(plannedName(" Lining,  1 yd ")).toBe("Lining, 1 yd");
  });
});

describe("projectPhotoPaths", () => {
  it("keeps a project's photos in its own folder, under the user's (PROJ-1)", () => {
    expect(projectPhotoPaths("user-1", "project-1", "photo-1")).toEqual({
      photo: "user-1/projects/project-1/photo-1.jpg",
      thumbnail: "user-1/projects/project-1/photo-1-thumb.jpg",
    });
  });
});

describe("photoDescription", () => {
  it("tidies the words, and blank is no description", () => {
    expect(photoDescription("  Finished   garment ")).toBe("Finished garment");
    expect(photoDescription("   ")).toBeNull();
    expect(photoDescription("x".repeat(250))).toHaveLength(200);
  });
});
