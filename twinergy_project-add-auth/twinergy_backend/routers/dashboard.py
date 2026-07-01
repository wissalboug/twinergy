"""GET /api/dashboard → DashboardResponse"""
import logging
from datetime import datetime

from fastapi import APIRouter, HTTPException

import database as db
import prediction_service as ps
import optimization_service as opt_svc
import alert_engine as ae
import demo_state
from sensor_simulator import simulator

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/api/dashboard")
def get_dashboard():
    # Demo: fixed 2025-01-15 10:00 so building is always occupied.  Real: datetime.now()
    effective_now = demo_state.get_effective_datetime()
    today         = effective_now.date()
    date_str      = today.strftime("%Y-%m-%d")
    hour          = effective_now.hour

    # --- Ensure we have today's forecast ---
    preds = db.get_predictions_for_date(date_str)
    if len(preds) < 24:
        try:
            ps.run_24h_forecast(today)
            preds = db.get_predictions_for_date(date_str)
        except Exception:
            logger.exception("Failed to generate today's forecast")

    preds_by_hour = {p["hour"]: p for p in preds}

    # --- Ensure we have today's optimization ---
    opt = db.get_optimization_for_date(date_str)
    if opt is None:
        try:
            opt = opt_svc.run_and_store(today)
        except Exception:
            logger.exception("Failed to run optimization")

    # --- Alerts ---
    try:
        ae.run(today)
    except Exception:
        logger.exception("Alert engine failed")
    alerts_raw = db.get_active_alerts()
    alerts = [{"type": a["type"], "message": a["message"]} for a in alerts_raw[:5]]

    # --- Forecast response ---
    load_forecast  = [round(preds_by_hour.get(h, {}).get("energy_predicted_kwh", 0.0), 4) for h in range(24)]
    solar_forecast = [round(preds_by_hour.get(h, {}).get("solar_predicted_kwh",  0.0), 4) for h in range(24)]

    grid_import = [
        round(max(0.0, load_forecast[h] - (solar_forecast[h] if solar_forecast else 0.0)), 4)
        for h in range(24)
    ]
    first_nonzero_gi = next(((h, v) for h, v in enumerate(grid_import) if v > 0), None)
    if first_nonzero_gi:
        logger.info("grid_import: first non-zero h%02d = %.4f kWh", first_nonzero_gi[0], first_nonzero_gi[1])

    forecast = {
        "date":          date_str,
        "load_forecast":  load_forecast,
        "solar_forecast": solar_forecast,
        "load_actual":   None,
        "solar_actual":  None,
        "accuracy":      {"r2": 0.0, "mae": 0.0, "mase": 0.0},
    }

    # --- Default optimization if still None ---
    if opt is None:
        from optimization.optimization import ELECTRICITY_PRICE
        opt = {
            "date":     date_str,
            "status":   "infeasible",
            "cost":     {"naive": 0.0, "solar_only": 0.0, "optimized": 0.0,
                         "savings_vs_naive_pct": 0.0, "savings_vs_solar_pct": 0.0},
            "schedule": [],
            "kpis":     {"self_consumption_pct": 0.0, "self_sufficiency_pct": 0.0,
                         "peak_grid_kw": 0.0, "total_grid_kwh": 0.0,
                         "total_solar_kwh": 0.0, "total_load_kwh": 0.0,
                         "total_charge_kwh": 0.0, "total_discharge_kwh": 0.0,
                         "total_curtail_kwh": 0.0},
        }

    # Sum from the same preds list already fetched above — avoids a second DB
    # query that could race with the scheduler writing between the two reads.
    today_total_kwh = sum(load_forecast)
    logger.info("dashboard: date=%s hour=%d per_hour=%s daily_total=%.4f kWh",
                date_str, hour,
                [round(v, 4) for v in load_forecast],
                today_total_kwh)

    latest_kwh       = db.get_last_reading_for_hour(date_str, hour)
    current_hour_kwh = latest_kwh if latest_kwh is not None else load_forecast[hour]
    last_sensor_raw  = db.get_last_reading_timestamp()
    last_sensor_at   = None
    if last_sensor_raw:
        try:
            ts = datetime.fromisoformat(last_sensor_raw)
            last_sensor_at = ts.strftime("%H:%M:%S")
        except ValueError:
            last_sensor_at = last_sensor_raw[:19]

    return {
        "date":                    date_str,
        "current_hour":            hour,
        "building_status":         simulator.building_status(effective_now),
        "today_forecast_total":    round(today_total_kwh, 2),
        "current_hour_consumption": round(current_hour_kwh, 4),
        "outdoor_temp":            simulator.outdoor_temp(effective_now),
        "last_sensor_at":          last_sensor_at,
        "alerts":                  alerts,
        "forecast":                forecast,
        "optimization":            opt,
        "grid_import":             grid_import,
    }
