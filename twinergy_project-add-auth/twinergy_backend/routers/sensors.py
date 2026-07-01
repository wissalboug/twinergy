"""
POST /api/sensors/ingest  — accept real sensor readings
POST /api/scenario/run   — predict energy/solar for a custom scenario
"""
import math
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

import database as db
from config import J_TO_KWH
from models_loader import models
from sensor_simulator import simulator

# ── Analytical solar constants ─────────────────────────────────────────────────
# EnergyPlus Ideal Loads reports HVAC thermal, not electrical consumption.
# For Algeria (gas heating, electric cooling), electrical = lights + equip + cooling/COP.
_LIGHTS_COL  = "Lights Electricity Energy [J]"
_EQUIP_COL   = "Electric Equipment Electricity Energy [J]"
_COOL_COL    = "Zone Ideal Loads Supply Air Total Cooling Energy [J]"
_COP_COOL    = 3.0   # typical split-AC COP (Algeria)

# Solar LSTM gives ~12 kWh regardless of season (no sun-angle correction).
# Analytical GHI formula with actual solar geometry is more accurate for scenarios.
_DIRECT_COL  = "Site Direct Solar Radiation Rate per Area [W/m2]"
_DIFFUSE_COL = "Site Diffuse Solar Radiation Rate per Area [W/m2]"
_SCENARIO_SOLAR_PEAK_KW = 6.0   # calibrated rooftop PV (6 kWp)
_SCENARIO_PR            = 0.78  # performance ratio (inverter + wiring + temp losses)
_LAT_RAD  = math.radians(36.38)              # Constantine, Algeria
_MID_DOY  = [15, 46, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]


def _analytical_solar_kwh(month: int, hour: int, direct_w: float, diffuse_w: float) -> float:
    """Estimate hourly PV output using solar geometry + GHI → kWh."""
    doy = _MID_DOY[month - 1]
    dec = math.radians(23.45 * math.sin(math.radians(360 / 365 * (doy - 81))))
    ha  = math.radians(15 * (hour - 12))
    sin_el = max(0.0,
        math.sin(_LAT_RAD) * math.sin(dec)
        + math.cos(_LAT_RAD) * math.cos(dec) * math.cos(ha)
    )
    ghi = direct_w * sin_el + diffuse_w
    return _SCENARIO_SOLAR_PEAK_KW * (ghi / 1000.0) * _SCENARIO_PR

router = APIRouter()

# ── Sensor ingest ──────────────────────────────────────────────────────────────

class SensorPayload(BaseModel):
    timestamp: str          # ISO format "2025-06-06T14:00:00"
    features: dict          # key-value pairs for any subset of the 25 features
    energy_actual_j: Optional[float] = None


@router.post("/api/sensors/ingest", status_code=201)
def ingest_sensor(payload: SensorPayload):
    try:
        ts = datetime.fromisoformat(payload.timestamp)
    except ValueError:
        raise HTTPException(status_code=422, detail="timestamp must be ISO format")

    db.insert_reading(ts, payload.features, payload.energy_actual_j)
    return {
        "status":    "accepted",
        "timestamp": ts.isoformat(),
        "features":  len(payload.features),
    }


# ── Scenario prediction ────────────────────────────────────────────────────────

_MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]

# Candidate occupancy column names — brackets are part of the EnergyPlus variable name
_OCC_COLS = ["Zone People Occupant Count []", "Zone People Occupant Count",
             "occupancy_count", "Zone People Count"]
# Candidate holiday flag column names
_HOL_COLS = ["Is_Holiday", "is_holiday", "IsHoliday"]


class ScenarioRequest(BaseModel):
    month:       int   = Field(..., ge=1, le=12)
    hour:        int   = Field(..., ge=0, le=23)
    temperature: float
    occupied:    bool
    is_holiday:  bool


def _interpret(
    month: int,
    hour: int,
    temperature: float,
    occupied: bool,
    is_holiday: bool,
    energy_kwh: float,
    solar_kwh: float,
) -> str:
    # Season
    if month in (12, 1, 2):
        season = "winter"
    elif month in (3, 4, 5):
        season = "spring"
    elif month in (6, 7, 8):
        season = "summer"
    else:
        season = "autumn"

    # Time of day
    if 6 <= hour < 12:
        tod = "morning"
    elif 12 <= hour < 17:
        tod = "afternoon"
    elif 17 <= hour < 21:
        tod = "evening"
    else:
        tod = "night"

    # Temperature adjective
    if temperature < 5:
        temp_adj = "freezing"
    elif temperature < 15:
        temp_adj = "cold"
    elif temperature < 25:
        temp_adj = "mild"
    elif temperature < 32:
        temp_adj = "warm"
    else:
        temp_adj = "hot"

    # Status
    if is_holiday:
        status_adj = "holiday"
    elif occupied:
        status_adj = "occupied"
    else:
        status_adj = "unoccupied"

    desc = f"{temp_adj.capitalize()} {status_adj} {season} {tod}"

    # Key insight
    if is_holiday or not occupied:
        insight = "building closed — base electrical load only"
    elif energy_kwh > 10:
        if temperature < 15:
            insight = "high heating demand — elevated grid draw expected"
        elif temperature > 27:
            insight = "high cooling demand — elevated grid draw expected"
        else:
            insight = "high energy demand — HVAC and occupancy loads active"
    elif energy_kwh > 3:
        insight = "moderate energy demand expected"
    else:
        insight = "low energy demand — minimal HVAC activity"

    # Solar coverage note
    if solar_kwh > 0.5 and energy_kwh > 0:
        coverage = solar_kwh / energy_kwh
        if coverage >= 0.8:
            insight += "; solar nearly covers full load"
        elif coverage >= 0.4:
            insight += "; solar covers significant portion of load"

    # Tariff hint
    if 17 <= hour <= 20 and occupied and not is_holiday:
        insight += "; Pointe tariff period — peak grid cost"
    elif (hour <= 5 or hour == 23) and (not occupied or is_holiday):
        insight += "; Nuit tariff — cheapest rate for battery charging"

    return f"{desc} — {insight}."


@router.post("/api/scenario/run")
def run_scenario(req: ScenarioRequest):
    if simulator._df is None:
        raise HTTPException(status_code=503, detail="Simulator dataset not loaded")

    df = simulator._df

    # 1 — Filter by month + hour
    sub = df[(df["month"] == req.month) & (df["hour"] == req.hour)]
    if sub.empty:
        sub = df[df["month"] == req.month]
    if sub.empty:
        sub = df

    # 2 — Filter by occupancy using whichever column exists
    occ_col = next((c for c in _OCC_COLS if c in df.columns), None)
    if occ_col:
        filtered = sub[sub[occ_col] > 0] if req.occupied else sub[sub[occ_col] == 0]
        if not filtered.empty:
            sub = filtered

    # 3 — Pick row with temperature closest to requested value
    temp_col = "Site Outdoor Air Drybulb Temperature [C]"
    if temp_col in sub.columns and not sub.empty:
        idx = (sub[temp_col] - req.temperature).abs().idxmin()
        row = sub.loc[idx]
    else:
        row = sub.iloc[0]

    # 4 — Energy: closed/holiday buildings draw zero; occupied buildings draw
    #     electrical load = lights + equipment + cooling electricity.
    #     The energy LSTM was trained on EnergyPlus "Total Building Energy" which
    #     includes HVAC thermal load (not electrical). Using the sub-components
    #     from the matched row gives physically correct kWh values.
    if not req.occupied or req.is_holiday:
        energy_kwh = 0.0
    else:
        lights_j = float(row[_LIGHTS_COL]) if _LIGHTS_COL in row.index else 0.0
        equip_j  = float(row[_EQUIP_COL])  if _EQUIP_COL  in row.index else 0.0
        cool_j   = float(row[_COOL_COL])   if _COOL_COL   in row.index else 0.0
        energy_j = lights_j + equip_j + cool_j / _COP_COOL
        energy_kwh = round(max(0.0, energy_j * J_TO_KWH), 3)

    # 5 — Solar: use median irradiance for this month/hour from the dataset
    #     (median gives typical-day conditions rather than the single matched row
    #     which tends to be a clear-sky extreme). Sun-angle geometry then converts
    #     irradiance to GHI, capturing the seasonal variation the LSTM model misses.
    mh_df = df[(df["month"] == req.month) & (df["hour"] == req.hour)]
    med_direct  = float(mh_df[_DIRECT_COL].median())  if _DIRECT_COL  in mh_df.columns else 0.0
    med_diffuse = float(mh_df[_DIFFUSE_COL].median()) if _DIFFUSE_COL in mh_df.columns else 0.0
    solar_kwh = round(_analytical_solar_kwh(req.month, req.hour, med_direct, med_diffuse), 3)

    net_kwh = round(max(0.0, energy_kwh - solar_kwh), 3)

    # 6 — Return structured response
    return {
        "energy_kwh": energy_kwh,
        "solar_kwh":  solar_kwh,
        "net_kwh":    net_kwh,
        "interpretation": _interpret(
            req.month, req.hour, req.temperature,
            req.occupied, req.is_holiday,
            energy_kwh, solar_kwh,
        ),
        "conditions_used": {
            "month":       _MONTH_NAMES[req.month - 1],
            "hour":        f"{req.hour:02d}:00",
            "temperature": f"{req.temperature}°C",
            "status":      "Occupied" if req.occupied else "Closed",
        },
    }
