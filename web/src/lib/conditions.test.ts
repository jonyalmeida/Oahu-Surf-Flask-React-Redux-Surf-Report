import { describe, expect, it } from "vitest";
import { angleBetween, compass, conditionsAt, days, honoluluHour, SPOTS, swellReaches, tides, windType, type Hourly } from "./conditions";

const pipeline = SPOTS.find((s) => s.id === "pipeline")!;
const time = Array.from({ length: 24 }, (_, i) => `2026-12-22T${String(i).padStart(2, "0")}:00`);
const fill = (n: number | null) => time.map(() => n);
const sample: Hourly = {
  time, wave_height: time.map((_, i) => 4 + i / 10), swell_wave_height: fill(5), swell_wave_period: fill(14), swell_wave_direction: fill(315),
  sea_level_height_msl: time.map((_, i) => Math.sin((i / 12) * Math.PI)), wind_speed_10m: fill(12), wind_direction_10m: fill(140),
};

describe("directions", () => {
  it("wraps around north", () => {
    expect(angleBetween(350, 10)).toBe(20);
    expect(compass(359)).toBe("N");
    expect(compass(-45)).toBe("NW");
  });
  it("calls wind from behind the beach offshore", () => {
    expect(windType(320, 140, 12)).toBe("Offshore");
    expect(windType(320, 320, 12)).toBe("Onshore");
    expect(windType(320, 50, 12)).toBe("Cross-shore");
    expect(windType(320, 320, 3)).toBe("Light");
  });
  it("knows a south swell misses the North Shore", () => {
    expect(swellReaches(pipeline.facing, 190)).toBe(false);
    expect(swellReaches(pipeline.facing, 315)).toBe(true);
  });
});

describe("forecast", () => {
  it("uses Honolulu time everywhere", () => {
    expect(honoluluHour(new Date("2026-12-22T09:30:00Z"))).toBe("2026-12-21T23:00");
    expect(honoluluHour(new Date("2026-12-22T10:05:00Z"))).toBe("2026-12-22T00:00");
  });
  it("reads one hour", () => {
    expect(conditionsAt(pipeline, sample, "2026-12-22T05:00")).toMatchObject({ wave: 4.5, wind: { type: "Offshore" }, reaches: true, tide: "Rising" });
    expect(conditionsAt(pipeline, sample, "2030-01-01T00:00")).toBeNull();
    expect(conditionsAt(pipeline, { ...sample, wave_height: fill(null) }, time[5]!)).toBeNull();
  });
  it("still shows waves when wind data is missing", () => {
    expect(conditionsAt(pipeline, { ...sample, wind_speed_10m: fill(null) }, time[5]!)).toMatchObject({ wave: 4.5, wind: null });
  });
  it("summarizes daylight hours only", () => {
    expect(days(pipeline, sample)).toEqual([{ date: "2026-12-22", low: 4.6, high: 5.8, period: 14, wind: "Offshore" }]);
  });
  it("finds high and low tide", () => {
    expect(tides(sample, "2026-12-22").map((t) => [t.type, t.time.slice(11)])).toEqual([["High", "06:00"], ["Low", "18:00"]]);
  });
});
