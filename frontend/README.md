# AERO INDIA – Air Quality Observatory

React + Vite frontend for the existing FastAPI service. PostgreSQL is accessed only through FastAPI; the website makes no direct database connections.

## Run the website

The backend should be running at `http://127.0.0.1:8000`.

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_API_URL` in `.env.local` if the backend uses another address.
3. From this folder, run:

   ```sh
   npm install
   npm run dev
   ```

4. Open the Vite URL printed in the terminal (normally `http://localhost:5173`).

## Website pages

- Overview: project summary and a live map whose station count, date, pollutant summary, and HCHO layer follow the map selection.
- Live AQI Map: switch among AQI, PM2.5, PM10, NO2, SO2, CO, O3, NH3, or HCHO hotspots. Changing the date or layer refetches the matching API data. Select a station marker to load all of its date-specific measurements, location, source, confidence, typical error, and API notes.
- Location Explorer: station/date lookup and the eight records from `/prediction`.
- AQI Trends: a station trend chart and records from `/trend`.
- HCHO Hotspots: date-refreshed ranked API results and map from `/hotspots`; selecting a marker or table row shows its coordinates, rank, HCHO and NO2 values.
- Model Analysis: existing project evaluation notes and documented limitations.
- Research & Methodology: data sources and project workflow.

## FastAPI routes used

The single API client is `src/data/api.js`. It calls:

- `GET /stations`
- `GET /dates`
- `GET /prediction?station_id=…&obs_date=…`
- `GET /predictions/day?obs_date=…&target=…`
- `GET /trend?station_id=…&target=AQI`
- `GET /hotspots?obs_date=…&limit=…`

The frontend displays API errors and empty responses; it does not supply demo measurements. Requests time out after 15 seconds and show a clear backend/database availability message. The Location Explorer defaults to `2026-11-10` when that date falls within the `/dates` range. The hotspot date defaults to `2026-11-25`, with the documented satellite window of `2026-11-19` through `2026-11-29`.

The map date controls use the available range returned by `/dates`; the backend does not provide a complete list of distinct supported dates. If a date inside that range has no records, the map displays the API-backed empty state instead of reusing stale markers.

## Checks and static deployment

```sh
npm run typecheck
npm run lint
npm run build
```

For static hosting, set `VITE_API_URL` to the deployed API origin before `npm run build`, then publish the generated `dist/` folder. Configure FastAPI CORS for the website's origin. `VITE_API_URL` is a public build-time setting, not a secret.
