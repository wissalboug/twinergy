"""
Wraps the MILP optimization module and maps its output to the TypeScript
OptimizationResponse contract.

Key transformations:
  - status: 'Optimal' → 'optimal', 'Infeasible' → 'infeasible'
  - cost.solar_only computed separately (not returned by run_optimization)
  - cost.savings_vs_solar_pct computed separately
  - load/solar in kWh → kW conversion already done upstream (1h intervals)
"""
import logging
import sys
import os
from datetime import date

# Make the sibling optimization/ package importable
_PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _PROJECT_ROOT not in sys.path:
    sys.path.insert(0, _PROJECT_ROOT)

from optimization.optimization import run_optimization, ELECTRICITY_PRICE

import database as db
from config import J_TO_KWH
import demo_state

logger = logging.getLogger(__name__)


def _solar_only_cost(load_kw: list[float], solar_kw: list[float]) -> float:
    """Cost if solar is used directly (no battery) — remaining load from grid."""
    return sum(
        ELECTRICITY_PRICE[t] * max(0.0, load_kw[t] - solar_kw[t])
        for t in range(24)
    )


def run_and_store(
    target_date: date | None = None,
    load_kwh: list[float] | None = None,
    solar_kwh: list[float] | None = None,
) -> dict:
    """
    Run MILP optimization for target_date, store result in DB, return
    a dict that matches the TypeScript OptimizationResponse shape exactly.

    load_kwh / solar_kwh: 24-element lists (kWh per hour == kW for 1-h intervals).
    If None, reads today's 24h forecast from the predictions table.
    """
    if target_date is None:
        target_date = date.today()

    if demo_state.is_enabled():
        target_date = demo_state.get_effective_datetime().date()

    date_str = target_date.strftime("%Y-%m-%d")

    # --- Fetch forecasts if not provided ---
    if load_kwh is None or solar_kwh is None:
        preds = db.get_predictions_for_date(date_str)
        if len(preds) < 24:
            # Pad missing hours with zeros
            by_hour = {p["hour"]: p for p in preds}
            load_kwh  = [by_hour.get(h, {}).get("energy_predicted_kwh", 0.0) for h in range(24)]
            solar_kwh = [by_hour.get(h, {}).get("solar_predicted_kwh", 0.0)  for h in range(24)]
        else:
            load_kwh  = [p["energy_predicted_kwh"] for p in sorted(preds, key=lambda x: x["hour"])]
            solar_kwh = [p["solar_predicted_kwh"]  for p in sorted(preds, key=lambda x: x["hour"])]

    # For 1-hour intervals kWh == kW numerically
    load_kw  = [float(v) for v in load_kwh]
    solar_kw = [float(v) for v in solar_kwh]

    logger.info(
        "Running MILP for %s | total load=%.2f kWh | total solar=%.2f kWh",
        date_str, sum(load_kw), sum(solar_kw),
    )

    # Building closed (summer break / weekend) — all loads are zero; skip MILP
    if sum(load_kw) == 0:
        logger.info("Optimization %s skipped: zero load (building closed)", date_str)
        result = {
            "date":   date_str,
            "status": "optimal",
            "cost": {
                "naive":                0.0,
                "solar_only":           0.0,
                "optimized":            0.0,
                "savings_vs_naive_pct": 0.0,
                "savings_vs_solar_pct": 0.0,
            },
            "schedule": [],
            "kpis": {
                "self_consumption_pct": 0.0, "self_sufficiency_pct": 100.0,
                "peak_grid_kw": 0.0, "total_grid_kwh": 0.0,
                "total_solar_kwh": round(sum(solar_kw), 4),
                "total_load_kwh": 0.0, "total_charge_kwh": 0.0,
                "total_discharge_kwh": 0.0, "total_curtail_kwh": 0.0,
            },
        }
        db.upsert_optimization(date_str, result)
        return result

    raw = run_optimization(load_kw, solar_kw)

    # --- Map to TypeScript shape ---
    status = raw["status"].lower()  # 'Optimal' → 'optimal'

    if status == "optimal":
        naive      = raw["cost_no_optimization"]
        optimized  = raw["cost_with_optimization"]
        solar_only = _solar_only_cost(load_kw, solar_kw)

        savings_vs_naive = round((naive - optimized) / naive * 100, 1) if naive else 0.0
        savings_vs_solar = round((solar_only - optimized) / solar_only * 100, 1) if solar_only else 0.0

        cost = {
            "naive":                round(naive,      2),
            "solar_only":           round(solar_only, 2),
            "optimized":            round(optimized,  2),
            "savings_vs_naive_pct": savings_vs_naive,
            "savings_vs_solar_pct": savings_vs_solar,
        }
        schedule = raw["schedule"]
        kpis     = raw["kpis"]
    else:
        # Infeasible — return meaningful zeros
        cost = {
            "naive":                0.0,
            "solar_only":           0.0,
            "optimized":            0.0,
            "savings_vs_naive_pct": 0.0,
            "savings_vs_solar_pct": 0.0,
        }
        schedule = []
        kpis = {
            "self_consumption_pct": 0.0, "self_sufficiency_pct": 0.0,
            "peak_grid_kw": 0.0, "total_grid_kwh": 0.0, "total_solar_kwh": 0.0,
            "total_load_kwh": 0.0, "total_charge_kwh": 0.0,
            "total_discharge_kwh": 0.0, "total_curtail_kwh": 0.0,
        }

    result = {
        "date":     date_str,
        "status":   status,
        "cost":     cost,
        "schedule": schedule,
        "kpis":     kpis,
    }

    db.upsert_optimization(date_str, result)
    logger.info("Optimization %s: status=%s, optimized=%.2f DA", date_str, status, cost["optimized"])
    return result


def get_for_date(target_date: date | None = None) -> dict | None:
    """Return cached optimization result from DB, or None if not computed yet."""
    if target_date is None:
        target_date = date.today()
    return db.get_optimization_for_date(target_date.strftime("%Y-%m-%d"))
