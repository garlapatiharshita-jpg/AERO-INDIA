# AQI-HCHO India - read-only API (FastAPI)
# Reads the PostgreSQL database aqi_hcho (restored from the v4 dump).
# Only change DB_PASSWORD below (or set the environment variable DB_PASSWORD).
#
# Install : pip install fastapi uvicorn sqlalchemy psycopg2-binary
# Run     : uvicorn main:app --reload
# Test    : open http://127.0.0.1:8000/docs in the browser

import os
from datetime import date
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import create_engine, inspect, text

# ---------------------------------------------------------------- settings
DB_USER = "postgres"
DB_PASSWORD = os.environ.get("DB_PASSWORD", "CHANGE_ME")   # <- change this
DB_HOST = "localhost"
DB_PORT = 5432
DB_NAME = "aqi_hcho"

engine = create_engine(
    f"postgresql+psycopg2://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}",
    pool_pre_ping=True,
)

# The station table's column names are found automatically.
_cols = [c["name"] for c in inspect(engine).get_columns("station")]


def _pick(*keys, default=None):
    for k in keys:
        for c in _cols:
            if k in c.lower():
                return c
    return default


ID_COL = "station_id" if "station_id" in _cols else _cols[0]
NAME_COL = _pick("name")
LAT_COL = _pick("lat")
LON_COL = _pick("lon", "lng")

app = FastAPI(title="AQI-HCHO India API (read only)")
app.add_middleware(CORSMiddleware, allow_origins=[""], allow_methods=["GET"], allow_headers=[""])


def _rows(sql, params=None):
    with engine.connect() as con:
        return [dict(r._mapping) for r in con.execute(text(sql), params or {})]


# ---------------------------------------------------------------- endpoints
@app.get("/")
def health():
    """Check that the API and the database are working."""
    n = _rows("select count(*) as n from service_prediction")[0]["n"]
    return {"status": "ok", "service_prediction_rows": n}


@app.get("/stations")
def stations():
    """1. List of stations (id, name, latitude, longitude)."""
    parts = [f'"{ID_COL}" as station_id']
    if NAME_COL:
        parts.append(f'"{NAME_COL}" as station_name')
    if LAT_COL:
        parts.append(f'"{LAT_COL}" as latitude')
    if LON_COL:
        parts.append(f'"{LON_COL}" as longitude')
    return _rows(f'select {", ".join(parts)} from station order by "{ID_COL}"')


@app.get("/prediction")
def prediction(station_id: int, obs_date: date):
    """2. All values for one station and one date (one row per target)."""
    rows = _rows(
        """select obs_date, station_id, target, value, source, confidence,
                  typical_rmse, note
           from service_prediction
           where station_id = :s and obs_date = :d
           order by target""",
        {"s": station_id, "d": obs_date},
    )
    if not rows:
        raise HTTPException(404, "No prediction for this station and date.")
    return rows


@app.get("/predictions/day")
def predictions_day(obs_date: date, target: str = Query("AQI")):
    """3. One target (default AQI) for all stations on one date - for a map or table."""
    parts = ["p.station_id"]
    if NAME_COL:
        parts.append(f's."{NAME_COL}" as station_name')
    if LAT_COL:
        parts.append(f's."{LAT_COL}" as latitude')
    if LON_COL:
        parts.append(f's."{LON_COL}" as longitude')
    parts += ["p.value", "p.source", "p.confidence", "p.typical_rmse", "p.note"]
    rows = _rows(
        f"""select {", ".join(parts)}
            from service_prediction p
            join station s on s."{ID_COL}" = p.station_id
            where p.obs_date = :d and p.target = :t
            order by p.station_id""",
        {"d": obs_date, "t": target},
    )
    if not rows:
        raise HTTPException(404, "No predictions for this date and target.")
    return rows


@app.get("/dates")
def dates(target: Optional[str] = None):
    """First and last date available in service_prediction."""
    r = _rows("select min(obs_date) as first_date, max(obs_date) as last_date from service_prediction")
    return r[0]