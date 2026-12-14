import { describe, expect, it } from "vitest";
import { choicesText } from "@/modules/projects/projects/load";
import { readSavedSizes, sameGroup, snapshotChanges, snapshotForSizes } from "@/modules/projects/projects/patterns";

// A pattern in a project: person, measurement snapshot, sizes, and views (PROJ-12 to PROJ-15). Sample data only (OSS-3).

describe("readSavedSizes", () => {
  it("reads the groups as saved, and leaves out anything else", () => {
    expect(
      readSavedSizes([
        { garments: null, range: null, sizes: ["14"] },
        { garments: ["jacket"], range: "6-22", sizes: ["18", 3] },
        "junk",
        null,
      ]),
    ).toEqual([
      { garments: null, range: null, sizes: ["14"] },
      { garments: ["jacket"], range: "6-22", sizes: ["18"] },
    ]);
    expect(readSavedSizes({ sizes: ["14"] })).toEqual([]);
  });
});

describe("sameGroup", () => {
  it("matches garments in any order and the same range", () => {
    expect(sameGroup({ garments: ["top", "jacket"], range: null }, { garments: ["jacket", "top"], range: null })).toBe(true);
    expect(sameGroup({ garments: ["jacket"], range: null }, { garments: ["pants"], range: null })).toBe(false);
    expect(sameGroup({ garments: null, range: "6-22" }, { garments: null, range: "24-32" })).toBe(false);
    expect(sameGroup({ garments: null, range: null }, { garments: null, range: null })).toBe(true);
  });
});

describe("snapshotForSizes", () => {
  it("suggests sizes from the project's copy, as entered (PROJ-14, UNIT-1)", () => {
    expect(
      snapshotForSizes([
        { measurementType: "bust", amount: 36, amountMin: null, unit: "in", originalText: "36", measuredOn: "2026-12-01", editedAt: null },
        { measurementType: "full_hip", amount: 100, amountMin: null, unit: "cm", originalText: "100 cm", measuredOn: null, editedAt: null },
      ]),
    ).toEqual([
      { measurementType: "bust", amount: 36, unit: "in", originalText: "36" },
      { measurementType: "full_hip", amount: 100, unit: "cm", originalText: "100 cm" },
    ]);
  });
});

describe("choicesText", () => {
  const people = [{ id: "p1", name: "Sample Person" }];

  it("asks for a choice when there's none", () => {
    expect(choicesText(undefined, people)).toBe("Choose who it's for and the sizes");
  });

  it("names the person, and the suggested sizes until sizes are chosen", () => {
    expect(choicesText({ personId: "p1", sizes: [] }, people)).toBe("For Sample Person · suggested sizes");
    expect(choicesText({ personId: "p1", sizes: [{ garments: null, range: null, sizes: ["14"] }] }, people)).toBe("For Sample Person · size 14");
    expect(choicesText({ personId: "p1", sizes: [{ garments: null, range: null, sizes: [] }] }, people)).toBe("For Sample Person · no sizes chosen");
  });

  it("lists each size once across a wardrobe's garments", () => {
    expect(
      choicesText(
        {
          personId: "p1",
          sizes: [
            { garments: ["jacket"], range: null, sizes: ["18"] },
            { garments: ["pants"], range: null, sizes: ["22", "18"] },
          ],
        },
        people,
      ),
    ).toBe("For Sample Person · sizes 18, 22");
  });

  it("shows sizes alone when the person was deleted", () => {
    expect(choicesText({ personId: null, sizes: [{ garments: null, range: null, sizes: ["14"] }] }, people)).toBe("Size 14");
  });
});

describe("snapshotChanges", () => {
  const copy = (measurementType: string, originalText: string, measuredOn: string | null, editedAt: string | null = null) => ({
    measurementType,
    amount: 1,
    amountMin: null,
    unit: "in",
    originalText,
    measuredOn,
    editedAt,
  });

  it("finds nothing when the copy matches the person's latest", () => {
    expect(snapshotChanges([copy("bust", "36", "2026-12-01")], [{ measurementType: "bust", originalText: "36", measuredOn: "2026-12-01" }])).toEqual([]);
  });

  it("lists new values, new measurements, and ones no longer recorded (PROJ-15)", () => {
    expect(
      snapshotChanges(
        [copy("bust", "36", "2026-12-01"), copy("waist", "30", "2026-12-01")],
        [
          { measurementType: "bust", originalText: "37", measuredOn: "2026-12-20" },
          { measurementType: "full_hip", originalText: "40", measuredOn: "2026-12-20" },
        ],
      ),
    ).toEqual([
      { measurementType: "bust", copied: "36", latest: "37", latestOn: "2026-12-20", edited: false },
      { measurementType: "waist", copied: "30", latest: null, latestOn: null, edited: false },
      { measurementType: "full_hip", copied: null, latest: "40", latestOn: "2026-12-20", edited: false },
    ]);
  });

  it("counts a change made for the project, since updating would replace it", () => {
    expect(
      snapshotChanges([copy("bust", "36 1/2", "2026-12-01", "2026-12-14T10:00:00Z")], [{ measurementType: "bust", originalText: "36", measuredOn: "2026-12-01" }]),
    ).toEqual([{ measurementType: "bust", copied: "36 1/2", latest: "36", latestOn: "2026-12-01", edited: true }]);
  });

  it("notices a new date even when the value is the same", () => {
    expect(snapshotChanges([copy("bust", "36", "2026-06-01")], [{ measurementType: "bust", originalText: "36", measuredOn: "2026-12-01" }])).toHaveLength(1);
  });
});
