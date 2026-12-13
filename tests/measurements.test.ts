import { describe, expect, it } from "vitest";
import { readMeasurementForm, shownDate, splitNameAndValue, today, usualUnit, type CurrentMeasurement } from "@/modules/projects/people/measurements";

// Recording a person's dated measurements (MEAS-2, MEAS-3). Sample data only (OSS-3).

describe("readMeasurementForm", () => {
  it("saves only the types filled in, each as a new record on the form's date", () => {
    const result = readMeasurementForm({ bust: "35 1/2", waist: "", hip: "38 in" }, "in", "2026-02-12", "2026-12-13");
    expect(result).toEqual({
      ok: true,
      records: [
        { measurement_type: "bust", amount: 35.5, unit: "in", original_text: "35 1/2 in", measured_on: "2026-02-12" },
        { measurement_type: "hip", amount: 38, unit: "in", original_text: "38 in", measured_on: "2026-02-12" },
      ],
    });
  });

  it("uses the form's unit when it's left off, and keeps a typed unit", () => {
    const result = readMeasurementForm({ waist: "71", height: "1.65 m" }, "cm", "2026-12-13", "2026-12-13");
    expect(result.ok && result.records.map((r) => [r.unit, r.original_text])).toEqual([
      ["cm", "71 cm"],
      ["m", "1.65 m"],
    ]);
  });

  it("flags amounts it can't read, and units that aren't body units", () => {
    const result = readMeasurementForm({ bust: "about", hip: "2 yd" }, "in", "2026-12-13", "2026-12-13");
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(["bust", "hip"]);
  });

  it("needs at least one measurement and a date that isn't in the future", () => {
    expect(readMeasurementForm({ bust: " " }, "in", "2026-12-13", "2026-12-13")).toEqual({
      ok: false,
      errors: { form: "Fill in at least one measurement." },
    });
    const future = readMeasurementForm({ bust: "35" }, "in", "2026-12-14", "2026-12-13");
    expect(!future.ok && future.errors.date).toBe("The date can't be in the future.");
    const blank = readMeasurementForm({ bust: "35" }, "in", "", "2026-12-13");
    expect(!blank.ok && blank.errors.date).toBe("Enter the date they were measured.");
  });
});

describe("helpers", () => {
  const m = (unit: string): CurrentMeasurement => ({ id: "1", measurementType: "bust", amount: 1, unit, originalText: "", measuredOn: "2026-01-01" });

  it("starts the form in the unit most measurements are in", () => {
    expect(usualUnit([])).toBe("in");
    expect(usualUnit([m("cm"), m("cm"), m("in")])).toBe("cm");
    expect(usualUnit([m("in"), m("cm")])).toBe("in");
  });

  it("writes dates like a person would", () => {
    expect(shownDate("2025-02-12")).toBe("Feb 12, 2025");
    expect(today(new Date(2026, 11, 3))).toBe("2026-12-03");
  });
});

describe("splitNameAndValue", () => {
  it("splits a value typed after a new measurement's name", () => {
    expect(splitNameAndValue("Crotch length back 20.5")).toEqual({ name: "Crotch length back", value: "20.5" });
    expect(splitNameAndValue("Upper arm  10 1/2 in")).toEqual({ name: "Upper arm", value: "10 1/2 in" });
    expect(splitNameAndValue("Waist to hip 22 cm")).toEqual({ name: "Waist to hip", value: "22 cm" });
  });

  it("leaves a name with no value as it is", () => {
    expect(splitNameAndValue(" Back crotch length ")).toEqual({ name: "Back crotch length", value: "" });
    expect(splitNameAndValue("20.5")).toEqual({ name: "20.5", value: "" });
  });
});
