import rawSpots from "../../../shared/spots.json";

export type Shore = "North" | "West" | "South" | "East";
export interface Spot { id: string; name: string; shore: Shore; lat: number; lon: number; /** Compass direction the beach faces. */ facing: number }
export interface Hourly {
  time: string[];
  wave_height: (number | null)[];
  swell_wave_height: (number | null)[];
  swell_wave_period: (number | null)[];
  swell_wave_direction: (number | null)[];
  sea_level_height_msl: (number | null)[];
  wind_speed_10m: (number | null)[];
  wind_direction_10m: (number | null)[];
}
export type Forecasts = Record<string, Hourly>;

export const SPOTS = rawSpots as Spot[];
export const SHORES: Shore[] = ["North", "West", "South", "East"];

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compass = (degrees: number) => POINTS[Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16]!;

/** Smallest angle between two compass directions, 0 to 180. */
export function angleBetween(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export type Wind = "Light" | "Offshore" | "Cross-shore" | "Onshore";
/** Wind directions say where wind comes from, so wind from behind the beach is offshore. */
export function windType(facing: number, from: number, mph: number): Wind {
  if (mph < 6) return "Light";
  const angle = angleBetween(facing, from);
  return angle > 120 ? "Offshore" : angle > 60 ? "Cross-shore" : "Onshore";
}

/** True when the swell can reach the beach directly instead of being blocked by the island. */
export const swellReaches = (facing: number, from: number) => angleBetween(facing, from) <= 80;

/** Current hour in Honolulu, in the same format as the forecast, such as 2026-12-22T06:00. */
export function honoluluHour(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Pacific/Honolulu", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:00`;
}

export interface Now { wave: number; swell: number; period: number; swellFrom: number; wind: { mph: number; from: number; type: Wind } | null; reaches: boolean; tide: "Rising" | "Falling" | null }

export function conditionsAt(spot: Spot, h: Hourly, hour: string): Now | null {
  const i = h.time.indexOf(hour);
  if (i < 0) return null;
  const [wave, swell, period, swellFrom, wind, windFrom] = [h.wave_height, h.swell_wave_height, h.swell_wave_period, h.swell_wave_direction, h.wind_speed_10m, h.wind_direction_10m].map((v) => v[i]);
  if (wave == null || swell == null || period == null || swellFrom == null) return null;
  const [level, next] = [h.sea_level_height_msl[i], h.sea_level_height_msl[i + 1]];
  return {
    wave, swell, period, swellFrom,
    wind: wind == null || windFrom == null ? null : { mph: wind, from: windFrom, type: windType(spot.facing, windFrom, wind) },
    reaches: swellReaches(spot.facing, swellFrom),
    tide: level == null || next == null ? null : next >= level ? "Rising" : "Falling",
  };
}

export interface Day { date: string; low: number; high: number; period: number; wind: Wind | null }
/** Daylight summary, 6 am to 6 pm, for each day in the forecast. */
export function days(spot: Spot, h: Hourly): Day[] {
  const byDate = new Map<string, number[]>();
  h.time.forEach((t, i) => {
    const hour = Number(t.slice(11, 13));
    if (hour >= 6 && hour <= 18 && h.wave_height[i] != null) byDate.set(t.slice(0, 10), [...(byDate.get(t.slice(0, 10)) ?? []), i]);
  });
  return [...byDate].map(([date, idx]) => {
    const heights = idx.map((i) => h.wave_height[i]!);
    const morning = idx.find((i) => h.time[i]!.endsWith("T09:00"));
    const mph = morning == null ? null : h.wind_speed_10m[morning];
    const from = morning == null ? null : h.wind_direction_10m[morning];
    return {
      date, low: Math.min(...heights), high: Math.max(...heights),
      period: Math.max(...idx.map((i) => h.swell_wave_period[i] ?? 0)),
      wind: mph == null || from == null ? null : windType(spot.facing, from, mph),
    };
  });
}

/** High and low tides for one date, found from hourly sea level. */
export function tides(h: Hourly, date: string) {
  const out: { time: string; type: "High" | "Low"; ft: number }[] = [];
  for (let i = 1; i < h.time.length - 1; i++) {
    if (!h.time[i]!.startsWith(date)) continue;
    const [a, b, c] = [h.sea_level_height_msl[i - 1], h.sea_level_height_msl[i], h.sea_level_height_msl[i + 1]];
    if (a == null || b == null || c == null) continue;
    if (b > a && b >= c) out.push({ time: h.time[i]!, type: "High", ft: b });
    if (b < a && b <= c) out.push({ time: h.time[i]!, type: "Low", ft: b });
  }
  return out;
}
