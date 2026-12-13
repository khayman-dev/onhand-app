import { describe, expect, it } from "vitest";
import type { AttributeDefinition } from "@/core/attributes/types";
import type { SleeveCharts } from "@/core/ai/readPatternSleeve";
import { searchDetails, searchOnItsOwn, shouldFindWebsite, withPatternLink } from "@/core/capture/websiteLink";
import { readReview, startPhotoReview } from "@/core/voice/review";

// Finding a pattern's website after a photo read on Add an item (CAP-11,
// CAP-5). Sample data only (OSS-3).

const def = (key: string, label: string, dataType: AttributeDefinition["dataType"] = "text"): AttributeDefinition => ({
  key,
  label,
  dataType,
  isMultiValue: false,
  listKey: null,
  allowedUnits: null,
  config: {},
});
const definitions = [
  def("brand", "Brand"),
  def("pattern_name", "Pattern name"),
  def("pattern_number", "Pattern number"),
  def("sizes", "Sizes"),
  def("pattern_link", "Pattern link", "url"),
];
const review = (values: Record<string, string>, defs = definitions) =>
  startPhotoReview({
    proposal: { values: Object.entries(values).map(([key, text]) => ({ key, label: key, value: text, text })), notes: "" },
    definitions: defs,
    lists: {},
  });

describe("searchDetails", () => {
  it("takes the brand, name, and number as the review has them", () => {
    expect(searchDetails(review({ brand: "Sample Patterns", pattern_name: "Hansie", pattern_number: "3185" }))).toEqual({
      brand: "Sample Patterns",
      name: "Hansie",
      number: "3185",
    });
  });

  it("needs a brand and a name or number", () => {
    expect(searchDetails(review({ brand: "Sample Patterns", pattern_number: "3185" }))).toEqual({ brand: "Sample Patterns", name: null, number: "3185" });
    expect(searchDetails(review({ pattern_name: "Hansie", pattern_number: "3185" }))).toBeNull();
    expect(searchDetails(review({ brand: "Sample Patterns", sizes: "8, 10" }))).toBeNull();
  });
});

describe("shouldFindWebsite", () => {
  it("looks for the website after a read with enough details and no link", () => {
    expect(shouldFindWebsite(review({ brand: "Sample Patterns", pattern_name: "Hansie" }))).toBe(true);
  });

  it("doesn't when the read already found a link, there's too little to search with, or patterns have no link", () => {
    expect(shouldFindWebsite(review({ brand: "Sample Patterns", pattern_name: "Hansie", pattern_link: "https://patterns.example.com/hansie" }))).toBe(false);
    expect(shouldFindWebsite(review({ brand: "Sample Patterns" }))).toBe(false);
    const noLink = definitions.filter((d) => d.key !== "pattern_link");
    expect(shouldFindWebsite(review({ brand: "Sample Patterns", pattern_name: "Hansie" }, noLink))).toBe(false);
  });
});

describe("withPatternLink", () => {
  it("adds the confirmed page as the Pattern link, in the item type's order, without tracking parameters", () => {
    const next = withPatternLink(
      review({ brand: "Sample Patterns", sizes: "8, 10" }),
      "https://patterns.example.com/products/hansie-3185?srsltid=abc123&utm_source=search",
    );
    expect(next.keys).toEqual(["brand", "sizes", "pattern_link"]);
    expect(next.values.pattern_link).toBe("https://patterns.example.com/products/hansie-3185");
    const read = readReview(next);
    expect(read.ok && read.details.attributes.pattern_link).toBe("https://patterns.example.com/products/hansie-3185");
  });

  it("replaces a link already there, and ignores an address that isn't a web address", () => {
    const first = withPatternLink(review({ brand: "Sample Patterns" }), "https://patterns.example.com/a");
    const second = withPatternLink(first, "https://patterns.example.com/b");
    expect(second.keys).toEqual(["brand", "pattern_link"]);
    expect(second.values.pattern_link).toBe("https://patterns.example.com/b");
    expect(withPatternLink(first, "not a link")).toBe(first);
  });
});

describe("searchOnItsOwn", () => {
  const charts = (yardage: number, body: number) =>
    ({
      views: [],
      yardage_chart: Array(yardage).fill({}),
      body_measurement_chart: Array(body).fill({}),
      finished_measurements: [],
      fabric_recommendations: [],
      notions_required: [],
    }) as unknown as SleeveCharts;
  const details = review({ brand: "Sample Patterns", pattern_name: "Hansie" });

  it("searches when the photos are missing the yardage or body measurement chart", () => {
    expect(searchOnItsOwn(details, charts(0, 0))).toBe(true);
    expect(searchOnItsOwn(details, charts(3, 0))).toBe(true);
    expect(searchOnItsOwn(details, charts(0, 3))).toBe(true);
  });

  it("waits for a tap when the photos have both", () => {
    expect(searchOnItsOwn(details, charts(3, 3))).toBe(false);
    expect(shouldFindWebsite(details)).toBe(true);
  });

  it("never searches when there's nothing to search with", () => {
    expect(searchOnItsOwn(review({ brand: "Sample Patterns" }), charts(0, 0))).toBe(false);
  });
});
