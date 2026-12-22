import island from "./oahu.json";
import type { Spot } from "./lib/conditions";

/** Coastline from GSHHG, projected so that 1000 units span the island. */
export const ISLAND = island.path;
const [west, east, , north] = island.bounds as [number, number, number, number];
const perLon = 1000 / (east - west);
const perLat = perLon / Math.cos((21.5 * Math.PI) / 180);
export const project = (lat: number, lon: number): [number, number] => [(lon - west) * perLon, (north - lat) * perLat];

export const VIEW = { x: -175, y: -20, w: 1370, h: 850 };

/** Where each name sits in the water beside its beach: offset and text anchor. */
export const LABELS: Record<string, [number, number, "start" | "middle" | "end"]> = {
  mokuleia: [-24, -20, "end"], haleiwa: [-22, -32, "end"], waimea: [-20, 2, "end"], pipeline: [-20, 0, "end"], sunset: [-20, -12, "end"],
  tracks: [-20, 8, "end"], maili: [-20, 8, "end"], makaha: [-20, 8, "end"],
  ewa: [-26, 46, "end"], "sand-island": [-16, 34, "end"], kaisers: [-12, 46, "end"], "diamond-head": [4, 40, "middle"], "china-walls": [2, 42, "start"],
  sandys: [20, 20, "start"], makapuu: [22, 6, "start"], "north-beach": [14, -24, "start"], "goat-island": [22, 8, "start"],
};
export const at = (spot: Spot) => project(spot.lat, spot.lon);

const line = (points: [number, number][]) => points.map(([lat, lon], i) => `${i ? "L" : "M"}${project(lat, lon).map((n) => n.toFixed(1)).join(" ")}`).join("");
/** Approximate crest lines of the two mountain ranges, for shading only. */
const KOOLAU: [number, number][] = [[21.67, -157.985], [21.615, -157.945], [21.55, -157.905], [21.49, -157.87], [21.43, -157.83], [21.385, -157.8], [21.355, -157.765], [21.335, -157.72], [21.315, -157.68]];
const WAIANAE: [number, number][] = [[21.565, -158.225], [21.535, -158.2], [21.507, -158.145], [21.465, -158.135], [21.43, -158.1], [21.385, -158.09], [21.36, -158.085]];
export const RIDGES = [line(KOOLAU), line(WAIANAE)];
/** Valleys that wander down from each crest. A fixed seed keeps the island the same on every visit. */
export const VALLEYS = (() => {
  let seed = 7, out = "";
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [ridge, left, right] of [[KOOLAU, 88, 30], [WAIANAE, 74, 44]] as const) {
    for (let s = 0; s < ridge.length - 1; s++) {
      const [ax, ay] = project(...ridge[s]!), [bx, by] = project(...ridge[s + 1]!);
      const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
      for (let d = random() * 8; d < len; d += 9 + random() * 13) {
        for (const [side, reach] of [[1, left], [-1, right]] as const) {
          let x = ax + ((bx - ax) * d) / len, y = ay + ((by - ay) * d) / len, turn = (random() - 0.5) * 0.9;
          const steps = 4, size = (reach * (0.45 + random() * 0.75)) / steps;
          out += `M${x.toFixed(1)} ${y.toFixed(1)}`;
          for (let k = 0; k < steps; k++) {
            turn += (random() - 0.5) * 0.7;
            const vx = side * nx, vy = side * ny;
            x += (vx * Math.cos(turn) - vy * Math.sin(turn)) * size; y += (vx * Math.sin(turn) + vy * Math.cos(turn)) * size;
            out += `L${x.toFixed(1)} ${y.toFixed(1)}`;
          }
        }
      }
    }
  }
  return out;
})();
