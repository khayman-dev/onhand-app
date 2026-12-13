import { describe, expect, it } from "vitest";
import type { BodyMeasurementEntry, SleeveCharts, YardageEntry } from "@/core/ai/readPatternSleeve";
import type { AttributeDefinition } from "@/core/attributes/types";
import { chooseWebsiteValue, combineWebsiteRead, websiteSummary, withWebsiteCharts } from "@/core/capture/combineReads";
import type { PatternRead } from "@/core/capture/readPattern";
import { startSpotCheck } from "@/core/capture/spotCheck";
import { readReview, setReviewValue, startPhotoReview } from "@/core/voice/review";

// Combining a photo read with the pattern's website after the user confirms
// it (CAP-5, CAP-11, VOICE-7). The photos come first. Sample data only (OSS-3).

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
  def("difficulty", "Difficulty"),
  def("pattern_link", "Pattern link", "url"),
];

const noCharts: SleeveCharts = {
  views: [],
  yardage_chart: [],
  body_measurement_chart: [],
  finished_measurements: [],
  fabric_recommendations: [],
  notions_required: [],
};
const yardage = (size: string, amount: number): YardageEntry => ({
  size,
  view: "A",
  material: "Fabric",
  nap: null,
  fabric_width: null,
  amount,
  unit: "yd",
  original_text: `${amount} yd`,
});
const bust = (size: string, amount: number): BodyMeasurementEntry =>
  ({ size, measurement_type: "bust", amount, amount_min: null, unit: "in", original_text: `${amount}` }) as BodyMeasurementEntry;

const read = (values: Record<string, string>, charts: Partial<SleeveCharts> = {}, toCheck: string[] = []): PatternRead => ({
  proposal: {
    values: Object.entries(values).map(([key, text]) => ({ key, label: key, value: text, text })),
    notes: "",
    charts: { ...noCharts, ...charts },
    toCheck,
  },
  definitions,
  lists: {},
  seconds: 30,
});

const photo = read(
  { brand: "Sample Patterns", pattern_name: "Hansie", sizes: "6-22", pattern_link: "https://patterns.example.com/hansie" },
  { yardage_chart: [yardage("8", 2), yardage("10", 2.25)], views: [{ label: "A", name: "Dress" }] },
);
const photoReview = () => startPhotoReview(photo);

describe("combineWebsiteRead", () => {
  it("keeps the photos' charts and lists, and adds the charts the photos didn't have", () => {
    const website = read(
      { brand: "Sample Patterns" },
      {
        yardage_chart: [yardage("8", 3)],
        body_measurement_chart: [bust("8", 33), bust("10", 34)],
        views: [{ label: "A", name: "Top" }],
        notions_required: [{ view: null, note: "Zip" }],
      },
    );
    const combined = combineWebsiteRead(photo, photoReview(), website);
    const charts = combined.read.proposal.charts;
    expect(charts.yardage_chart).toEqual(photo.proposal.charts.yardage_chart);
    expect(charts.views).toEqual([{ label: "A", name: "Dress" }]);
    expect(charts.body_measurement_chart).toHaveLength(2);
    expect(charts.notions_required).toEqual([{ view: null, note: "Zip" }]);
    expect(combined.websiteCharts).toEqual(["body_measurement_chart"]);
  });

  it("fills in details the photos didn't have, in the item type's order", () => {
    const website = read({ brand: "Sample Patterns", pattern_number: "3185", difficulty: "Beginner" });
    const combined = combineWebsiteRead(photo, photoReview(), website);
    expect(combined.filled).toEqual(["pattern_number", "difficulty"]);
    expect(combined.review.keys).toEqual(["brand", "pattern_name", "pattern_number", "sizes", "difficulty", "pattern_link"]);
    expect(combined.review.values.pattern_number).toBe("3185");
    expect(combined.conflicts).toEqual([]);
  });

  it("fills in a detail the user cleared in the review", () => {
    const cleared = setReviewValue(photoReview(), "sizes", "");
    const combined = combineWebsiteRead(photo, cleared, read({ sizes: "0-30" }));
    expect(combined.filled).toEqual(["sizes"]);
    expect(combined.review.values.sizes).toBe("0-30");
  });

  it("shows details that differ side by side and keeps the photos' value until the user chooses", () => {
    const website = read({ brand: "sample patterns", sizes: "6-24" });
    const combined = combineWebsiteRead(photo, photoReview(), website);
    expect(combined.conflicts).toEqual([
      { key: "sizes", label: "Sizes", photo: "6-22", website: "6-24", photoValue: "6-22", websiteValue: "6-24" },
    ]);
    expect(combined.review.values.sizes).toBe("6-22");
    const chosen = chooseWebsiteValue(combined.review, combined.conflicts[0], "website");
    expect(chosen.values.sizes).toBe("6-24");
    expect(chooseWebsiteValue(chosen, combined.conflicts[0], "photo").values.sizes).toBe("6-22");
  });

  it("keeps the Pattern link the user confirmed", () => {
    const website = read({ pattern_link: "https://shop.example.com/hansie?ref=1" });
    const combined = combineWebsiteRead(photo, photoReview(), website);
    expect(combined.review.values.pattern_link).toBe("https://patterns.example.com/hansie");
    expect(combined.conflicts).toEqual([]);
    expect(combined.filled).toEqual([]);
  });

  it("adds the website's notes to check only when something came from it", () => {
    const website = read({ brand: "Sample Patterns" }, {}, ["Size 30 has no yardage."]);
    expect(combineWebsiteRead(photo, photoReview(), website).read.proposal.toCheck).toEqual([]);
    const adds = read({ difficulty: "Beginner" }, {}, ["Size 30 has no yardage."]);
    expect(combineWebsiteRead(photo, photoReview(), adds).read.proposal.toCheck).toEqual(["From the website: Size 30 has no yardage."]);
  });

  it("saves like any reviewed details", () => {
    const combined = combineWebsiteRead(photo, photoReview(), read({ pattern_number: "3185" }));
    const reviewed = readReview(combined.review);
    expect(reviewed.ok && reviewed.details.attributes.pattern_number).toBe("3185");
  });
});

describe("withWebsiteCharts", () => {
  it("adds spot check entries for the website's charts and keeps the ones already checked", () => {
    const check = startSpotCheck(photo.proposal.charts);
    const confirmed = { items: check.items.map((i) => ({ ...i, status: "confirmed" as const })) };
    const combined = combineWebsiteRead(photo, photoReview(), read({}, { body_measurement_chart: [bust("8", 33), bust("10", 34)] }));
    const next = withWebsiteCharts(confirmed, combined.read.proposal.charts, combined.websiteCharts);
    expect(next.items.slice(0, confirmed.items.length)).toEqual(confirmed.items);
    expect(next.items.slice(confirmed.items.length).map((i) => [i.chart, i.status])).toEqual([["body_measurement_chart", "open"]]);
  });

  it("changes nothing when the website added no charts", () => {
    const check = startSpotCheck(photo.proposal.charts);
    expect(withWebsiteCharts(check, photo.proposal.charts, [])).toEqual(check);
  });
});

describe("websiteSummary", () => {
  it("says what the website added", () => {
    const website = read({ pattern_number: "3185", difficulty: "Beginner", sizes: "6-24" }, { body_measurement_chart: [bust("8", 33)] });
    expect(websiteSummary(combineWebsiteRead(photo, photoReview(), website))).toBe(
      "Filled in Pattern number and Difficulty. Added the body measurement chart the photos didn't have. One detail differs from the photos: choose under Choose one, near Save.",
    );
  });

  it("says so when the website added nothing", () => {
    expect(websiteSummary(combineWebsiteRead(photo, photoReview(), read({ brand: "Sample Patterns" })))).toBe(
      "The photos already had everything the website gave.",
    );
  });
});
