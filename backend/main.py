
# ============================================================
# AERO INDIA - READ-ONLY FASTAPI API
# PostgreSQL-backed historical observations and predictions
#
# Run from Surface_AQI_HCHO_Project:
# python -m uvicorn backend.main:app --reload
# ============================================================

import os
import re
from datetime import date, datetime
from functools import lru_cache
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import URL
from sqlalchemy.exc import SQLAlchemyError


# ------------------------------------------------------------
# 1. APPLICATION
# ------------------------------------------------------------

app = FastAPI(
    title="AERO INDIA API",
    description=(
        "Read-only API for air quality observations, "
        "stored predictions, AQI trends and HCHO hotspots."
    ),
    version="1.0.0"
)

# Development CORS configuration.
# Restrict origins to your deployed frontend in production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


# ------------------------------------------------------------
# 2. DATABASE CONFIGURATION
# ------------------------------------------------------------

DB_USER = os.environ.get("DB_USER", "postgres")
DB_PASSWORD = os.environ.get("DB_PASSWORD", "")
DB_HOST = os.environ.get("DB_HOST", "localhost")
DB_PORT = int(os.environ.get("DB_PORT", "5432"))
DB_NAME = os.environ.get("DB_NAME", "aqi_hcho_2026")

DATABASE_URL = URL.create(
    drivername="postgresql+psycopg2",
    username=DB_USER,
    password=DB_PASSWORD or None,
    host=DB_HOST,
    port=DB_PORT,
    database=DB_NAME,
)

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=1800,
)


# ------------------------------------------------------------
# 3. DATABASE HELPERS
# ------------------------------------------------------------

def _rows(sql, params=None):
    try:
        with engine.connect() as connection:
            result = connection.execute(
                text(sql),
                params or {}
            )
            return [dict(row._mapping) for row in result]

    except SQLAlchemyError as exc:
        print("Database query error:", type(exc).__name__)

        raise HTTPException(
            status_code=503,
            detail=(
                "Database is unavailable. Check PostgreSQL, "
                "DB_PASSWORD and DB_NAME configuration."
            )
        )


def _date_string(value):
    if value is None:
        return None

    if isinstance(value, datetime):
        return value.date().isoformat()

    if isinstance(value, date):
        return value.isoformat()

    return str(value)[:10]


def _pick(columns, *keys):
    for key in keys:
        for column in columns:
            if key in column.lower():
                return column

    return None


def _obs_find(columns, pattern, exclude=None):
    for column in columns:
        name = column.lower()

        if re.search(pattern, name):
            if not exclude or not re.search(exclude, name):
                return column

    return None


# ------------------------------------------------------------
# 4. DATABASE SCHEMA DISCOVERY
# ------------------------------------------------------------

@lru_cache(maxsize=1)
def _schema():

    try:
        inspector = inspect(engine)

        station_columns = [
            column["name"]
            for column in inspector.get_columns("station")
        ]

        observation_columns = [
            column["name"]
            for column in inspector.get_columns("daily_observation")
        ]

        if not station_columns:
            raise HTTPException(
                status_code=503,
                detail="Station table has no available columns."
            )

        station_id = (
            "station_id"
            if "station_id" in station_columns
            else station_columns[0]
        )

        station_name = _pick(station_columns, "name")
        latitude = _pick(station_columns, "lat")
        longitude = _pick(station_columns, "lon", "lng")

        observation_date = (
            "obs_date"
            if "obs_date" in observation_columns
            else _obs_find(observation_columns, r"date")
        )

        hcho_column = _obs_find(
            observation_columns,
            r"hcho"
        )

        satellite_no2 = (
            "no2_sat"
            if "no2_sat" in observation_columns
            else _obs_find(
                observation_columns,
                r"no2.*sat|sat.*no2"
            )
        )

        measured = {
            "AQI": _obs_find(observation_columns, r"^aqi"),
            "PM2.5": _obs_find(observation_columns, r"pm2"),
            "PM10": _obs_find(observation_columns, r"pm10"),
            "NO2": _obs_find(
                observation_columns,
                r"^no2",
                exclude=r"sat"
            ),
            "SO2": _obs_find(observation_columns, r"^so2"),
            "CO": _obs_find(
                observation_columns,
                r"^co($|_|\()"
            ),
            "O3": _obs_find(observation_columns, r"^o3"),
            "NH3": _obs_find(observation_columns, r"^nh3"),
        }

        measured = {
            target: column
            for target, column in measured.items()
            if column
        }

        return {
            "station_columns": station_columns,
            "observation_columns": observation_columns,
            "station_id": station_id,
            "station_name": station_name,
            "latitude": latitude,
            "longitude": longitude,
            "observation_date": observation_date,
            "hcho": hcho_column,
            "satellite_no2": satellite_no2,
            "measured": measured,
        }

    except HTTPException:
        raise

    except SQLAlchemyError as exc:
        print("Schema inspection error:", type(exc).__name__)

        raise HTTPException(
            status_code=503,
            detail="Could not inspect PostgreSQL database schema."
        )


def _station_parts(alias, schema):
    parts = []

    if schema["station_name"]:
        parts.append(
            f'{alias}."{schema["station_name"]}" AS station_name'
        )

    if schema["latitude"]:
        parts.append(
            f'{alias}."{schema["latitude"]}" AS latitude'
        )

    if schema["longitude"]:
        parts.append(
            f'{alias}."{schema["longitude"]}" AS longitude'
        )

    return parts


# ------------------------------------------------------------
# 5. HEALTH CHECK
# ------------------------------------------------------------

@app.get("/")
def health():

    result = _rows(
        "SELECT COUNT(*) AS n FROM service_prediction"
    )

    schema = _schema()

    return {
        "status": "ok",
        "database": DB_NAME,
        "service_prediction_rows": result[0]["n"],
        "measured_targets": list(schema["measured"]),
        "message": "AERO INDIA API is running."
    }


# ------------------------------------------------------------
# 6. MONITORING STATIONS
# ------------------------------------------------------------

@app.get("/stations")
def stations():

    schema = _schema()

    columns = [
        f'"{schema["station_id"]}" AS station_id'
    ]

    if schema["station_name"]:
        columns.append(
            f'"{schema["station_name"]}" AS station_name'
        )

    if schema["latitude"]:
        columns.append(
            f'"{schema["latitude"]}" AS latitude'
        )

    if schema["longitude"]:
        columns.append(
            f'"{schema["longitude"]}" AS longitude'
        )

    for extra in ("city", "state"):
        if extra in schema["station_columns"]:
            columns.append(f'"{extra}" AS {extra}')

    sql = f"""
        SELECT {", ".join(columns)}
        FROM station
        ORDER BY "{schema["station_id"]}"
    """

    return _rows(sql)


# ------------------------------------------------------------
# 7. AVAILABLE HISTORICAL DATE RANGE
# ------------------------------------------------------------

@app.get("/dates")
def dates():

    prediction_range = _rows("""
        SELECT
            MIN(obs_date) AS first_date,
            MAX(obs_date) AS last_date
        FROM service_prediction
    """)[0]

    first_dates = []
    last_dates = []

    if prediction_range["first_date"]:
        first_dates.append(
            _date_string(prediction_range["first_date"])
        )

        last_dates.append(
            _date_string(prediction_range["last_date"])
        )

    schema = _schema()

    observation_date = schema["observation_date"]

    if observation_date:
        observation_range = _rows(f"""
            SELECT
                MIN("{observation_date}") AS first_date,
                MAX("{observation_date}") AS last_date
            FROM daily_observation
        """)[0]

        if observation_range["first_date"]:
            first_dates.append(
                _date_string(observation_range["first_date"])
            )

            last_dates.append(
                _date_string(observation_range["last_date"])
            )

    return {
        "first_date": min(first_dates) if first_dates else None,
        "last_date": max(last_dates) if last_dates else None
    }


# ------------------------------------------------------------
# 8. MEASURED CPCB VALUES
# ------------------------------------------------------------

def _measured_station_day(station_id, observation_day):

    schema = _schema()

    observation_date = schema["observation_date"]
    measured = schema["measured"]

    if not observation_date or not measured:
        return []

    select_columns = ", ".join(
        f'"{column}" AS "{target}"'
        for target, column in measured.items()
    )

    result = _rows(
        f"""
        SELECT {select_columns}
        FROM daily_observation
        WHERE station_id = :station_id
          AND "{observation_date}" = :observation_day
        LIMIT 1
        """,
        {
            "station_id": station_id,
            "observation_day": observation_day
        }
    )

    if not result:
        return []

    records = []

    for target in measured:

        value = result[0].get(target)

        records.append({
            "obs_date": observation_day,
            "station_id": station_id,
            "target": target,
            "value": value,
            "source": (
                "measured"
                if value is not None
                else "unavailable"
            ),
            "confidence": (
                "high"
                if value is not None
                else None
            ),
            "typical_rmse": None,
            "note": "CPCB ground measurement"
        })

    return records


# ------------------------------------------------------------
# 9. INDIVIDUAL STATION PREDICTIONS
# ------------------------------------------------------------

@app.get("/prediction")
def prediction(
    station_id: int,
    obs_date: date
):

    rows = _rows(
        """
        SELECT
            obs_date,
            station_id,
            target,
            value,
            source,
            confidence,
            typical_rmse,
            note
        FROM service_prediction
        WHERE station_id = :station_id
          AND obs_date = :obs_date
        ORDER BY target
        """,
        {
            "station_id": station_id,
            "obs_date": obs_date
        }
    )

    if not rows:
        rows = _measured_station_day(
            station_id,
            obs_date
        )

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="No data for this station and date."
        )

    return rows


# ------------------------------------------------------------
# 10. DAILY PREDICTIONS FOR ALL STATIONS
# ------------------------------------------------------------

@app.get("/predictions/day")
def predictions_day(
    obs_date: date,
    target: str = Query("AQI")
):

    schema = _schema()

    station_id = schema["station_id"]

    parts = ["p.station_id"]

    parts += _station_parts("s", schema)

    parts += [
        "p.value",
        "p.source",
        "p.confidence",
        "p.typical_rmse",
        "p.note"
    ]

    rows = _rows(
        f"""
        SELECT {", ".join(parts)}
        FROM service_prediction p
        JOIN station s
          ON s."{station_id}" = p.station_id
        WHERE p.obs_date = :obs_date
          AND p.target = :target
        ORDER BY p.station_id
        """,
        {
            "obs_date": obs_date,
            "target": target
        }
    )

    # Fallback to measured CPCB records when
    # no stored prediction exists for the date.

    if not rows and target in schema["measured"]:

        column = schema["measured"][target]
        station_parts = _station_parts("s", schema)

        parts = [
            "o.station_id"
        ] + station_parts + [
            f'o."{column}" AS value',
            "'measured' AS source",
            "'high' AS confidence",
            "NULL AS typical_rmse",
            "'CPCB ground measurement' AS note"
        ]

        rows = _rows(
            f"""
            SELECT {", ".join(parts)}
            FROM daily_observation o
            JOIN station s
              ON s."{station_id}" = o.station_id
            WHERE o."{schema["observation_date"]}" = :obs_date
              AND o."{column}" IS NOT NULL
            ORDER BY o.station_id
            """,
            {"obs_date": obs_date}
        )

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="No data for this date and target."
        )

    return rows


# ------------------------------------------------------------
# 11. STATION-WISE AQI TRENDS
# SUPPORTS HISTORICAL START AND END DATE FILTERS
# ------------------------------------------------------------

@app.get("/trend")
def trend(
    station_id: int,
    target: str = Query("AQI"),
    start: Optional[date] = None,
    end: Optional[date] = None
):

    if start and end and start > end:
        raise HTTPException(
            status_code=400,
            detail="Start date cannot be later than end date."
        )

    params = {
        "station_id": station_id,
        "target": target
    }

    prediction_sql = """
        SELECT
            obs_date,
            value,
            source,
            confidence
        FROM service_prediction
        WHERE station_id = :station_id
          AND target = :target
    """

    if start:
        prediction_sql += " AND obs_date >= :start"
        params["start"] = start

    if end:
        prediction_sql += " AND obs_date <= :end"
        params["end"] = end

    prediction_sql += " ORDER BY obs_date"

    rows = _rows(prediction_sql, params)

    # Prevent measured records from replacing dates
    # already containing stored predictions.

    existing_dates = {
        _date_string(row["obs_date"])
        for row in rows
    }

    schema = _schema()

    observation_date = schema["observation_date"]
    measured_column = schema["measured"].get(target)

    if observation_date and measured_column:

        measured_params = {
            "station_id": station_id
        }

        measured_sql = f"""
            SELECT
                "{observation_date}" AS obs_date,
                "{measured_column}" AS value,
                'measured' AS source,
                'high' AS confidence
            FROM daily_observation
            WHERE station_id = :station_id
              AND "{measured_column}" IS NOT NULL
        """

        if start:
            measured_sql += f' AND "{observation_date}" >= :start'
            measured_params["start"] = start

        if end:
            measured_sql += f' AND "{observation_date}" <= :end'
            measured_params["end"] = end

        measured_sql += f' ORDER BY "{observation_date}"'

        measured_rows = _rows(
            measured_sql,
            measured_params
        )

        for record in measured_rows:

            record_date = _date_string(record["obs_date"])

            if record_date not in existing_dates:
                rows.append(record)
                existing_dates.add(record_date)

    rows.sort(
        key=lambda row: _date_string(row["obs_date"])
    )

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="No data for this station and target."
        )

    return rows


# ------------------------------------------------------------
# 12. HCHO HOTSPOTS
# ------------------------------------------------------------

@app.get("/hotspots")
def hotspots(
    obs_date: date,
    limit: int = Query(10, ge=1, le=100)
):

    schema = _schema()

    observation_date = schema["observation_date"]
    hcho_column = schema["hcho"]
    no2_column = schema["satellite_no2"]

    if not observation_date or not hcho_column:
        raise HTTPException(
            status_code=500,
            detail="HCHO or observation date column not found."
        )

    parts = ["o.station_id"]

    parts += _station_parts("s", schema)

    parts.append(
        f'o."{hcho_column}" AS hcho'
    )

    if no2_column:
        parts.append(
            f'o."{no2_column}" AS no2'
        )
    else:
        parts.append(
            "NULL AS no2"
        )

    sql = f"""
        SELECT {", ".join(parts)}
        FROM daily_observation o
        JOIN station s
          ON s."{schema["station_id"]}" = o.station_id
        WHERE o."{observation_date}" = :obs_date
          AND o."{hcho_column}" IS NOT NULL
        ORDER BY o."{hcho_column}" DESC
        LIMIT :limit
    """

    rows = _rows(
        sql,
        {
            "obs_date": obs_date,
            "limit": limit
        }
    )

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="No HCHO data available for this date."
        )

    for index, row in enumerate(rows, start=1):
        row["rank"] = index

    return rows


# ------------------------------------------------------------
# END OF AERO INDIA API
# ------------------------------------------------------------
