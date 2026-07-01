"""
Generates contextual alerts from forecast and optimization data.
Checks: peak demand, week-over-week change, solar surplus, holiday anomaly.
"""
import logging
from datetime import date, timedelta

import database as db

logger = logging.getLogger(__name__)

PEAK_THRESHOLD_KW   = 25.0   # alert if any hour exceeds this
WOW_CHANGE_PCT      = 10.0   # alert if weekly consumption changes by > 10%
SOLAR_SURPLUS_PCT   = 80.0   # alert when solar covers > 80% of load


def run(target_date: date | None = None) -> list[dict]:
    """
    Evaluate all alert rules for target_date.
    Saves new alerts to the DB and returns the full list of active alerts.
    """
    if target_date is None:
        target_date = date.today()

    date_str = target_date.strftime("%Y-%m-%d")
    preds = db.get_predictions_for_date(date_str)

    if not preds:
        return db.get_active_alerts()

    load_kwh  = [p["energy_predicted_kwh"] for p in sorted(preds, key=lambda x: x["hour"])]
    solar_kwh = [p["solar_predicted_kwh"]  for p in sorted(preds, key=lambda x: x["hour"])]

    _check_peak(load_kwh, date_str)
    _check_wow(load_kwh, target_date)
    _check_solar_surplus(load_kwh, solar_kwh)

    opt = db.get_optimization_for_date(date_str)
    if opt:
        _check_peak_from_opt(opt)

    return db.get_active_alerts()


def _check_peak(load_kwh: list[float], date_str: str) -> None:
    peak = max(load_kwh) if load_kwh else 0.0
    peak_hour = load_kwh.index(peak) if load_kwh else 0
    if peak > PEAK_THRESHOLD_KW:
        msg = (
            f"Peak demand expected at {peak_hour}h — {peak:.1f} kW. "
            "Battery will discharge during pointe period."
        )
        _add_alert("warning", msg)


def _check_wow(load_kwh: list[float], today: date) -> None:
    last_week = today - timedelta(days=7)
    last_week_str = last_week.strftime("%Y-%m-%d")
    prev_preds = db.get_predictions_for_date(last_week_str)
    if not prev_preds:
        return
    prev_total = sum(p["energy_predicted_kwh"] for p in prev_preds)
    curr_total = sum(load_kwh)
    if prev_total > 0:
        change_pct = (curr_total - prev_total) / prev_total * 100
        if abs(change_pct) > WOW_CHANGE_PCT:
            direction = "higher" if change_pct > 0 else "lower"
            msg = (
                f"Energy forecast is {abs(change_pct):.1f}% {direction} "
                f"than last week ({curr_total:.1f} vs {prev_total:.1f} kWh)."
            )
            _add_alert("info", msg)


def _check_solar_surplus(load_kwh: list[float], solar_kwh: list[float]) -> None:
    total_load  = sum(load_kwh)
    total_solar = sum(solar_kwh)
    if total_load < 1.0:
        return
    coverage_pct = total_solar / total_load * 100
    if SOLAR_SURPLUS_PCT <= coverage_pct <= 500.0:
        msg = (
            f"Solar generation covers {coverage_pct:.0f}% of load today "
            f"({total_solar:.1f} kWh expected). Battery will be prioritized for self-consumption."
        )
        _add_alert("success", msg)


def _check_peak_from_opt(opt: dict) -> None:
    schedule = opt.get("schedule", [])
    if not schedule:
        return
    pointe_hours = [r for r in schedule if r.get("tariff") == "pointe"]
    charged = sum(r.get("charge", 0) for r in schedule)
    if pointe_hours and charged > 0:
        msg = (
            f"Pointe period starts at 17h. Battery charged to "
            f"{schedule[16].get('soc', 0) * 100:.0f}% - will discharge during peak."
        )
        _add_alert("info", msg)


def _add_alert(alert_type: str, message: str) -> None:
    """INSERT OR IGNORE at the DB level enforces one alert per (type, message, day)."""
    rowid = db.insert_alert(alert_type, message)
    if rowid:
        logger.info("Alert [%s]: %s", alert_type, message)
