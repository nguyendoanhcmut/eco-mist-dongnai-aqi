# HCMC Fixed-Location Map App

This repository is the HCMC fixed-location iteration of the React + Vite + MapLibre app. It is configured for a fixed user origin at `10.7769,106.7009`, so the app does not request browser geolocation.

## Setup and Run

```bash
npm install --no-audit --no-fund
npm run dev -- --host 127.0.0.1 --port 5179 --strictPort
```

Open the local development app at:

```text
http://127.0.0.1:5179/eco-mist-dongnai-aqi/
```

## App Behavior

- Uses curated HCMC places across districts with a popup-first place/search flow.
- Place and search popups show `Đi tới`; routing starts only after that action.
- The popup route action shows exactly two cool route candidates.
- Selecting a route candidate draws a single `route-best` line on the map.
- The user can chat with `Agent`; `Agent` knows the fixed location, recommends places or areas from user preferences, waits for confirmation, then routes and draws on the map.
- The map includes a subtle static green overlay using fill/line styling only.
- The app uses no dot markers and has no Overpass dependency during app load.

## Validation

Run the validators from the repository root:

```bash
npm run lint -- --max-warnings=0
npm run build
node --test
```

Validation should cover linting, the production build, and Node test files. External API behavior can vary, so route and map flows should retain fallback/static behavior when network APIs are unavailable or rate-limited.

## External APIs and Environment

The app can use OSRM, Open-Meteo, and Overpass. These public services may be transient, slow, unavailable, or rate-limited; the app should continue to provide fallback/static behavior where implemented.

Keep runtime environment values in `.env`, and do not commit secrets, API keys, tokens, passwords, logs, or other sensitive values.
