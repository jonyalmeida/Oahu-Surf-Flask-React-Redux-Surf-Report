# Oahu Surf

Live wave, wind and tide forecasts for 17 surf spots around Oahu.

**[Open the live app](https://jonyalmeida.github.io/oahu-surf/)**

I first built this in 2020. The site it depended on for forecasts later shut down, so I rebuilt it in December 2026 with a new data source, a new interface and a safer API. I directed AI coding agents for the rebuild. You can still see [the original](../../tree/ac342d2).

## What it does

- Opens on the biggest spot that the current swell can reach
- Shows a map of the island with swell moving in the forecast direction, at a pace set by its period
- Lets you drag through the next 7 days and watch the map change with the forecast
- Works out whether wind is offshore or onshore from the direction each beach faces
- Flags spots that the island shelters from the current swell
- Saves your favorite spots

## How it works

| Part | Stack |
|---|---|
| `web/` | React, TypeScript, Vite |
| `api/` | Python, Flask, SQLAlchemy, PostgreSQL or SQLite |
| `shared/spots.json` | Spot locations used by both |

The live app is static: it gets forecasts straight from [Open-Meteo](https://open-meteo.com/) and keeps favorites in your browser. The Flask API is optional. It adds accounts, favorites that follow you between devices, and one shared forecast cache.

Some decisions worth a look:

- **One cached forecast for every spot.** Two upstream requests cover all 17 spots for 30 minutes. If Open-Meteo is down, the API keeps serving the last good forecast for up to 6 hours, then says it's unavailable. If only the wind data fails, waves still show. See [`forecast.py`](api/surf/forecast.py).
- **The session decides who you are.** The 2020 version trusted a user ID sent by the browser. Now favorites always belong to the signed-in user.
- **Everything runs on Honolulu time**, wherever you open it.

## Run it

Web app only:

```sh
cd web && npm install && npm run dev
```

With accounts:

```sh
cd api && python -m venv .venv && . .venv/bin/activate && pip install -e '.[dev]'
export SECRET_KEY=$(python -c "import secrets; print(secrets.token_hex(32))")
export DATABASE_URL=sqlite:///surf.db COOKIE_SECURE=0
flask --app surf run

# in another terminal
cd web && VITE_USE_API=1 npm run dev
```

## Test it

```sh
cd api && python -m pytest
cd web && npm test && npm run build
```

## Limits

- Heights come from an open-ocean model with a grid several miles wide. Waves at the beach will differ, so don't use this for safety decisions.
- The API has no rate limiting or password reset yet, so it isn't ready for public sign-ups.

MIT License. Forecast data by Open-Meteo, CC BY 4.0. Coastline from [GSHHG](https://www.soest.hawaii.edu/pwessel/gshhg/), LGPL. The mountain shading is an illustration, not survey data.
