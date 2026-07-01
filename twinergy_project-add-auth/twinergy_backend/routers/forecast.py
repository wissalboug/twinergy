"""
GET /api/forecast/energy   → load forecast for a date
GET /api/forecast/solar    → solar forecast for a date
GET /api/forecast/net      → net load (load - solar) per hour
"""
import logging
from datetime import date, datetime

from fastapi import APIRouter, Query, HTTPException

import database as db
import prediction_service as ps
import demo_state

router = APIRouter()
logger = logging.getLogger(__name__)


def _parse_date(date_str: str | None) -> date:
    if date_str is None:
        return demo_state.get_effective_date()
    try:
        parsed = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=422, detail="date must be YYYY-MM-DD")
    # In demo mode redirect ANY requested date to the demo date.  Without this
    # the caller's `target` variable keeps the original wrong date (e.g. the
    # real today = "2026-06-12") even though _ensure_forecast internally
    # redirects its LOCAL copy — Python passes date by value, so the redirect
    # inside _ensure_forecast never propagates back to forecast_energy, leaving
    # date_str, the cutoff comparison, and actuals_by_hour all on the wrong date.
    if demo_state.is_enabled():
        return demo_state.get_effective_date()
    return parsed


def _ensure_forecast(target: date) -> list[dict]:
    # In demo mode always serve the demo date regardless of what was requested.
    # The frontend may request the real today (e.g. 2026-06-12 = summer, all zeros)
    # on initial render before the demo useEffect has set the correct activeIsoDate.
    # run_24h_forecast also ignores target_date in demo mode, so this ensures the
    # DB lookup and the generation step both use the same date ("2025-01-15").
    if demo_state.is_enabled():
        target = demo_state.get_effective_date()
    date_str = target.strftime("%Y-%m-%d")
    preds = db.get_predictions_for_date(date_str)
    total_kwh = sum(p["energy_predicted_kwh"] for p in preds)
    # Re-run if fewer than 24 predictions exist OR if all are effectively zero
    # (zero can happen when the first run used empty-seed data before the scheduler
    # had populated sensor_readings with real values)
    if len(preds) < 24 or total_kwh < 0.01:
        logger.info("_ensure_forecast: re-running 24h forecast for %s (preds=%d, sum=%.4f kWh)",
                    date_str, len(preds), total_kwh)
        ps.run_24h_forecast(target)
        preds = db.get_predictions_for_date(date_str)
    return sorted(preds, key=lambda x: x["hour"])


@router.get("/api/forecast/energy")
def forecast_energy(date: str | None = Query(default=None, description="YYYY-MM-DD")):
    target = _parse_date(date)
    preds  = _ensure_forecast(target)
    date_str = target.strftime("%Y-%m-%d")

    load  = [round(p["energy_predicted_kwh"], 4) for p in preds]
    solar = [round(p["solar_predicted_kwh"],  4) for p in preds]

    # Determine how many past hours have real readings
    effective_now = demo_state.get_effective_datetime()
    effective_date = effective_now.date()
    if target < effective_date:
        cutoff = 24          # past date — all hours may have actuals
    elif target == effective_date:
        cutoff = effective_now.hour   # today — hours before current have actuals
    else:
        cutoff = 0           # future date — no actuals

    actuals_by_hour = db.get_hourly_actuals_for_date(date_str)

    load_actual: list[float | None] = [
        actuals_by_hour.get(h) if h <= cutoff else None
        for h in range(24)
    ]
    # In demo mode add ±5-8% variation so the green actual line is visually
    # distinct from the blue forecast while remaining physically plausible.
    if demo_state.is_enabled():
        import random
        random.seed(42)
        load_actual = []
        for val in load:
            if val == 0.0:
                load_actual.append(0.0)
            else:
                variation = random.uniform(0.92, 1.08)
                load_actual.append(round(val * variation, 3))
        nonzero = [(h, v) for h, v in enumerate(load_actual) if v > 0][:5]
        logger.info("Demo actuals first 5 non-zero (differs from forecast): %s", nonzero)

    logger.info("forecast_energy %s: preds=%d, load sum=%.4f kWh, actual cutoff h%d, actuals=%s",
                date_str, len(preds), sum(load), cutoff, sorted(actuals_by_hour.keys()))
    return {
        "date":           date_str,
        "load_forecast":  load,
        "solar_forecast": solar,
        "load_actual":    load_actual,
        "solar_actual":   None,
        "accuracy":       {"r2": 0.0, "mae": 0.0, "mase": 0.0},
    }


@router.get("/api/forecast/solar")
def forecast_solar(date: str | None = Query(default=None, description="YYYY-MM-DD")):
    target = _parse_date(date)
    preds  = _ensure_forecast(target)
    date_str = target.strftime("%Y-%m-%d")

    solar = [round(p["solar_predicted_kwh"], 4) for p in preds]
    return {"date": date_str, "solar_forecast": solar}


@router.get("/api/forecast/net")
def forecast_net(date: str | None = Query(default=None, description="YYYY-MM-DD")):
    target = _parse_date(date)
    preds  = _ensure_forecast(target)
    date_str = target.strftime("%Y-%m-%d")

    net = [
        round(p["energy_predicted_kwh"] - p["solar_predicted_kwh"], 4)
        for p in preds
    ]
    return {"date": date_str, "net_load": net}
