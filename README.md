# Map Mát / Eco-Mist

Map Mát is a React + Vite + MapLibre app for exploring Đồng Nai air quality and eco-conscious route options. It combines public weather, air-quality, map, and routing data to display map context and render route recommendations, including the best route layer (`route-best`) and agent-triggered `get_route` flows.

## Setup and Run

```bash
npm install --no-audit --no-fund
npm run dev -- --host 127.0.0.1 --port 5178 --strictPort
```

Open the app at:

```text
http://127.0.0.1:5178/eco-mist-dongnai-aqi/
```

## Validation

```bash
npm run lint -- --max-warnings=0
npm run build
node --test
```

Route validation was performed against the local Vite URL above with real public APIs. The route flow includes timeout/fallback resilience in the route service, MapLibre rendering for `route-best`, agent callback dispatch for `get_route`, and shared route contract support with preference aliases.

## External APIs

The app uses public OSRM routing, Open-Meteo weather/air-quality, and Overpass data. These services can be intermittently slow or rate-limited, so route validation may occasionally require retrying.

Runtime environment values belong in `.env`, which is excluded from source control. Do not commit or document secret values.
