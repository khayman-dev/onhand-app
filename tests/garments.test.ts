import { describe, expect, it } from "vitest";
import { garmentGroups, groupSuggested, viewGarments } from "@/modules/projects/sizes/garments";

const garments = [
  { value: "top", label: "Top" },
  { value: "pants", label: "Pants" },
  { value: "jacket", label: "Jacket" },
  { value: "dress", label: "Dress" },
  { value: "shorts", label: "Shorts" },
];

describe("garments on a wardrobe pattern", () => {
  it("groups garments sized by the same measurements", () => {
    expect(garmentGroups(["jacket", "top", "pants"], { bust: ["jacket", "top"], high_bust: ["jacket", "top"], hip: ["pants"] })).toEqual([
      { key: "bust+high_bust", garments: ["jacket", "top"], measurements: ["bust", "high_bust"] },
      { key: "hip", garments: ["pants"], measurements: ["hip"] },
    ]);
  });

  it("a dress sized by bust and hip is one group", () => {
    expect(garmentGroups(["dress"], { bust: ["dress"], hip: ["dress"] })).toEqual([
      { key: "bust+hip", garments: ["dress"], measurements: ["bust", "hip"] },
    ]);
  });

  it("each group's suggestion is the sizes its measurements fit", () => {
    const range = {
      range: null,
      sizes: ["18", "22"],
      compared: [
        { measurementType: "bust", size: "18" },
        { measurementType: "hip", size: "22" },
      ],
      notes: [],
      fitting: [],
    } as never;
    expect(groupSuggested({ key: "bust", garments: ["jacket"], measurements: ["bust"] }, range)).toEqual(["18"]);
    expect(groupSuggested({ key: "hip", garments: ["pants"], measurements: ["hip"] }, range)).toEqual(["22"]);
  });
});

describe("matching a view to its garment by name", () => {
  it("finds the garment in the view's name", () => {
    expect(viewGarments("Jacket", garments)).toEqual(["jacket"]);
    expect(viewGarments("Lined pants with pockets", garments)).toEqual(["pants"]);
    expect(viewGarments("TOPS", garments)).toEqual(["top"]);
    expect(viewGarments("Shorts", garments)).toEqual(["shorts"]);
  });

  it("a name that is no garment, or only part of a word, matches nothing", () => {
    expect(viewGarments("Tunic", garments)).toEqual([]);
    expect(viewGarments("Topstitched tunic", garments)).toEqual([]);
  });

  it("a view that names two garments matches both", () => {
    expect(viewGarments("Top and pants", garments)).toEqual(["top", "pants"]);
  });
});
