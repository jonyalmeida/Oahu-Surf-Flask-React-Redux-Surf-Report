"""Fetches marine and wind forecasts from Open-Meteo and caches them."""

import json
import threading
import time
from pathlib import Path

import requests

SPOTS = json.loads((Path(__file__).resolve().parents[2] / "shared" / "spots.json").read_text())
SPOT_IDS = {spot["id"] for spot in SPOTS}

MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"
WIND_URL = "https://api.open-meteo.com/v1/forecast"
MARINE_FIELDS = "wave_height,swell_wave_height,swell_wave_period,swell_wave_direction,sea_level_height_msl"
WIND_FIELDS = "wind_speed_10m,wind_direction_10m"


class ForecastUnavailable(Exception):
    pass


class ForecastService:
    """Keeps one forecast for all spots. Serves the last good one if the provider fails."""

    def __init__(self, ttl=1800, retry_after=60, max_stale=6 * 3600, get=requests.get, clock=time.monotonic):
        self.ttl, self.retry_after, self.max_stale = ttl, retry_after, max_stale
        self._get, self._clock = get, clock
        self._lock = threading.Lock()
        self._data, self._fetched_at, self._next_try = None, None, 0

    def all(self):
        with self._lock:
            now = self._clock()
            if now >= self._next_try:
                try:
                    self._data, self._fetched_at = self._fetch(), now
                    self._next_try = now + self.ttl
                except (requests.RequestException, ValueError, KeyError):
                    self._next_try = now + self.retry_after
            if self._data is None or now - self._fetched_at > self.max_stale:
                raise ForecastUnavailable
            return self._data

    def _fetch(self):
        shared = {
            "latitude": ",".join(str(s["lat"]) for s in SPOTS),
            "longitude": ",".join(str(s["lon"]) for s in SPOTS),
            "timezone": "Pacific/Honolulu",
            "forecast_days": 7,
        }
        marine = self._request(MARINE_URL, {**shared, "hourly": MARINE_FIELDS, "length_unit": "imperial"})
        try:
            wind = self._request(WIND_URL, {**shared, "hourly": WIND_FIELDS, "wind_speed_unit": "mph"})
        except (requests.RequestException, ValueError):
            # Waves matter most, so serve them even without wind.
            blank = [None] * len(marine[0]["hourly"]["time"])
            wind = [{"hourly": {k: blank for k in WIND_FIELDS.split(",")}}] * len(SPOTS)
        return {
            spot["id"]: {**marine[i]["hourly"], **{k: wind[i]["hourly"][k] for k in WIND_FIELDS.split(",")}}
            for i, spot in enumerate(SPOTS)
        }

    def _request(self, url, params):
        response = self._get(url, params=params, timeout=10)
        response.raise_for_status()
        body = response.json()
        if not isinstance(body, list) or len(body) != len(SPOTS):
            raise ValueError("Unexpected forecast response")
        return body
