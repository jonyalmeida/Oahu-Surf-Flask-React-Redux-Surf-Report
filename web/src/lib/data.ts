import { SPOTS, type Forecasts } from "./conditions";

/** Set VITE_USE_API=1 to use the Flask API. Without it the app runs on its own and keeps favorites in this browser. */
export const USE_API = import.meta.env.VITE_USE_API === "1";

export interface Account { username: string; favorites: string[] }

async function api<T>(path: string, method = "GET", body: unknown = {}): Promise<T> {
  const res = await fetch(`/api${path}`, method === "GET" ? {} : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data as T;
}

const WIND = ["wind_speed_10m", "wind_direction_10m"] as const;

export async function loadForecasts(signal: AbortSignal): Promise<Forecasts> {
  if (USE_API) return api<Forecasts>("/forecast");
  const shared = `latitude=${SPOTS.map((s) => s.lat).join()}&longitude=${SPOTS.map((s) => s.lon).join()}&timezone=Pacific%2FHonolulu&forecast_days=7`;
  const get = async (url: string, fields: string) => {
    const res = await fetch(`${url}?${shared}&${fields}`, { signal });
    const body = await res.json();
    if (!res.ok || !Array.isArray(body) || body.length !== SPOTS.length) throw new Error("The forecast is unavailable right now.");
    return body;
  };
  const [marine, wind] = await Promise.all([
    get("https://marine-api.open-meteo.com/v1/marine", "length_unit=imperial&hourly=wave_height,swell_wave_height,swell_wave_period,swell_wave_direction,sea_level_height_msl"),
    get("https://api.open-meteo.com/v1/forecast", `wind_speed_unit=mph&hourly=${WIND.join()}`).catch(() => null), // Waves matter most, so show them even without wind.
  ]);
  return Object.fromEntries(SPOTS.map((spot, i) => [spot.id, { ...marine[i].hourly, ...Object.fromEntries(WIND.map((k) => [k, wind?.[i].hourly[k] ?? marine[i].hourly.time.map(() => null)])) }]));
}

const KEY = "oahu-surf-favorites";
export const localFavorites = {
  read(): string[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      return Array.isArray(saved) ? saved.filter((id): id is string => SPOTS.some((s) => s.id === id)) : [];
    } catch { return []; }
  },
  write(ids: string[]) { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* private browsing */ } },
};

export const account = {
  me: () => api<Account | null>("/me"),
  enter: (mode: "login" | "signup", username: string, password: string) => api<Account>(`/${mode}`, "POST", { username, password }),
  logout: () => api<null>("/logout", "POST"),
  favorite: (id: string, on: boolean) => api<Account>(`/favorites/${id}`, on ? "PUT" : "DELETE"),
};
