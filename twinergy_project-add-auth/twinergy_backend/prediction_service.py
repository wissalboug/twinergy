"""
Energy and solar prediction orchestration.

run_hourly_prediction() — predicts the current hour and stores results.
run_24h_forecast()      — autoregressive 24-hour forecast for a given date.
"""
import logging
from datetime import datetime, date
from copy import deepcopy

from config import ENERGY_FEATURES, J_TO_KWH, LOOKBACK
import database as db
import demo_state
from models_loader import models
from sensor_simulator import simulator

logger = logging.getLogger(__name__)

def _build_demo_seed() -> tuple[list[dict], list[float]]:
    """
    Return (seed_features, seed_energies) — the last 24 non-zero-energy rows
    from the dataset (December data), identical to the seed written by
    seed_initial_data() into sensor_readings.

    December data is used instead of January medians because January h09 has
    the dataset's highest median energy (28 kWh), which biases the LSTM toward
    a h09 peak.  December h09 ≈ 20-24 kWh gives a smoother context that lets
    the Jan 15 features drive the peak to 10-13h as expected.
    """
    import pandas as pd
    from config import DATASET_PATH

    df         = pd.read_csv(DATASET_PATH, parse_dates=["Timestamp"])
    energy_col = "Total Building Energy [J]"

    non_zero = df[df[energy_col] > 0]
    seed_df  = non_zero.tail(24) if len(non_zero) >= 24 else df.tail(24)

    seed_features: list[dict] = []
    seed_energies: list[float] = []

    for _, row in seed_df.iterrows():
        feats = {f: float(row[f]) if f in row.index else 0.0 for f in ENERGY_FEATURES}
        seed_features.append(feats)
        seed_energies.append(float(row[energy_col]))

    return seed_features, seed_energies


def _run_demo_forecast(target_date: date) -> dict:
    """
    Autoregressive 24h forecast for demo mode.

    Uses the same sliding-window loop as run_24h_forecast in normal mode but
    seeds the context from December dataset rows (the last 24 non-zero rows)
    instead of the DB.  The December seed gives the LSTM the same temporal
    context as a normal forecast day, producing a smooth bell curve that peaks
    at 10–13h — matching the original behaviour before demo mode was added.

    Closed hours are overridden to 0 regardless of LSTM output.
    """
    date_str = target_date.strftime("%Y-%m-%d")
    blank    = {f: 0.0 for f in ENERGY_FEATURES}

    seed_features, seed_energies = _build_demo_seed()

    predicted_energies: list[float] = []
    forecast_features:  list[dict]  = []
    load_forecast_kwh:  list[float] = []
    solar_forecast_kwh: list[float] = []

    for h in range(24):
        dt           = datetime(target_date.year, target_date.month, target_date.day, h)
        sensor_feats = simulator.get_reading(dt)
        solar_feats  = simulator.get_solar_features(dt)

        def _lag(offset: int) -> float:
            idx = h - offset
            if idx >= 0:
                return predicted_energies[idx]
            seed_idx = len(seed_energies) + idx   # idx is negative
            return seed_energies[seed_idx] if 0 <= seed_idx < len(seed_energies) else 0.0

        full_feats = {f: float(sensor_feats.get(f, 0.0)) for f in ENERGY_FEATURES}
        full_feats["energy_lag_1h"]  = _lag(1)
        full_feats["energy_lag_2h"]  = _lag(2)
        full_feats["energy_lag_3h"]  = _lag(3)
        full_feats["energy_lag_24h"] = _lag(24)

        # Sliding window identical to run_24h_forecast normal mode
        combined       = seed_features + forecast_features + [full_feats]
        predict_window = combined[-LOOKBACK:]
        if len(predict_window) < LOOKBACK:
            predict_window = [dict(blank)] * (LOOKBACK - len(predict_window)) + predict_window

        energy_j = models.predict_energy(predict_window)
        if simulator.building_status(dt) == "closed":
            energy_j = 0.0
        solar_w = models.predict_solar(solar_feats)
        if h == 12:
            logger.info("Demo solar raw h12: %.1f W (before cap)", solar_w)
        if dt.hour < 6 or dt.hour >= 20:
            solar_w = 0.0
        solar_w = min(solar_w, 3000.0)  # 20 kWp × ~15% Jan insolation ≈ 3 kW max

        if h == 8:
            logger.info("Demo h08 prediction: %.3f kWh", energy_j * J_TO_KWH)

        predicted_energies.append(energy_j)
        forecast_features.append(full_feats)

        db.upsert_prediction(date_str, h, energy_j, solar_w, full_feats)
        load_forecast_kwh.append(round(energy_j * J_TO_KWH, 4))
        solar_forecast_kwh.append(round(solar_w / 1000.0, 4))

    logger.info(
        "Demo 24h forecast %s: total=%.2f kWh per_hour=%s",
        date_str, sum(load_forecast_kwh),
        [f"{v:.3f}" for v in load_forecast_kwh],
    )
    return {
        "date":           date_str,
        "load_forecast":  load_forecast_kwh,
        "solar_forecast": solar_forecast_kwh,
        "load_actual":    None,
        "solar_actual":   None,
        "accuracy":       {"r2": 0.0, "mae": 0.0, "mase": 0.0},
    }


def _fill_lag_features(features: dict, date_str: str, hour: int) -> dict:
    """Return a copy of features with the four lag columns filled from the DB."""
    f = deepcopy(features)
    f["energy_lag_1h"]  = db.get_energy_at_offset(date_str, hour, 1)
    f["energy_lag_2h"]  = db.get_energy_at_offset(date_str, hour, 2)
    f["energy_lag_3h"]  = db.get_energy_at_offset(date_str, hour, 3)
    f["energy_lag_24h"] = db.get_energy_at_offset(date_str, hour, 24)
    return f


def _build_window(current_features: dict) -> list[dict]:
    """
    Build a LOOKBACK-length feature window ending with current_features.
    Pads with zeroed dicts if the DB has fewer than LOOKBACK-1 prior readings.
    """
    prior = db.get_last_n_readings(LOOKBACK - 1)
    blank = {f: 0.0 for f in ENERGY_FEATURES}
    window: list[dict] = []

    if len(prior) < LOOKBACK - 1:
        window = [dict(blank)] * (LOOKBACK - 1 - len(prior))

    for r in prior:
        feats = r["features"]
        window.append({f: float(feats.get(f, 0.0)) for f in ENERGY_FEATURES})

    window.append({f: float(current_features.get(f, 0.0)) for f in ENERGY_FEATURES})
    return window  # length == LOOKBACK


# ── Public API ─────────────────────────────────────────────────────────────────

def run_hourly_prediction(dt: datetime | None = None) -> dict:
    """
    Predict energy and solar for the current (or given) hour.
    In demo mode uses DEMO_HOUR on the demo date so the scheduler continuously
    refreshes the occupied-hour slot and values fluctuate every 2 minutes.
    Stores results in the DB and returns a summary dict.
    """
    if dt is None:
        # Demo: fixed datetime(2025-01-15, 12:00);  Real: datetime.now()
        dt = demo_state.get_effective_datetime()

    date_str = dt.strftime("%Y-%m-%d")
    hour     = dt.hour
    logger.info(
        "Hourly job: demo_mode=%s, effective_dt=%s h%02d",
        demo_state.is_enabled(), date_str, hour,
    )

    sensor_feats  = simulator.get_reading(dt)
    solar_feats   = simulator.get_solar_features(dt)
    full_features = _fill_lag_features(sensor_feats, date_str, hour)

    if demo_state.is_enabled():
        # Skip the LSTM (which gives near-zero results without demo context).
        # Instead derive the reading from the stored 24h forecast ± 5% variation
        # so the card shows realistic values that change every 2 minutes.
        import random
        forecast_j = db.get_prediction_for_hour(date_str, hour)
        if forecast_j and forecast_j > 0:
            energy_j = forecast_j * random.uniform(0.95, 1.05)
        else:
            energy_j = 0.0
        solar_w = models.predict_solar(solar_feats)
        if dt.hour < 6 or dt.hour >= 20:
            solar_w = 0.0
        solar_w = min(solar_w, 3000.0)
    else:
        window   = _build_window(full_features)
        energy_j = models.predict_energy(window)
        if simulator.building_status(dt) == "closed":
            energy_j = 0.0
        solar_w  = models.predict_solar(solar_feats)
        if dt.hour < 6 or dt.hour >= 20:
            solar_w = 0.0
        solar_w = min(solar_w, 3000.0)  # 20 kWp × ~15% Jan insolation ≈ 3 kW max
        db.upsert_prediction(date_str, hour, energy_j, solar_w, full_features)

    db.insert_reading(dt, full_features, energy_actual_j=energy_j)

    logger.info(
        "Hourly prediction %s h%02d: %.0f J (%.3f kWh), solar %.1f W",
        date_str, hour, energy_j, energy_j * J_TO_KWH, solar_w,
    )
    return {
        "date":       date_str,
        "hour":       hour,
        "energy_j":   energy_j,
        "energy_kwh": round(energy_j * J_TO_KWH, 4),
        "solar_w":    round(solar_w, 2),
        "solar_kwh":  round(solar_w / 1000.0, 4),
    }


def run_24h_forecast(target_date: date | None = None) -> dict:
    """
    Autoregressive 24-hour energy + solar forecast for target_date.
    In demo mode delegates to _run_demo_forecast() which predicts each hour
    independently to avoid autoregressive error accumulation.

    Normal mode sliding-window approach:
      - Start with the last LOOKBACK readings from sensor_readings (seeded data).
      - At each hour h, build the 24-element input window as the last 24 rows
        from (seeded rows + all previously computed forecast rows + current row).
      - The current row's lag features are taken from predicted_energies (for
        hours already forecast) or from the seeded sensor_readings energy values.
    """
    if target_date is None:
        target_date = date.today()

    if demo_state.is_enabled():
        # Always use the demo date regardless of what the caller passed.
        # Callers such as _ensure_forecast or the startup code pass the real
        # today (e.g. 2026-06-12 = summer → all zeros); the demo must generate
        # the forecast for the fixed demo date (2025-01-15) every time.
        demo_target = demo_state.get_effective_datetime().date()
        return _run_demo_forecast(demo_target)

    date_str = target_date.strftime("%Y-%m-%d")
    blank    = {f: 0.0 for f in ENERGY_FEATURES}

    # ── Seed the prior context ────────────────────────────────────────────────
    prior_readings = db.get_last_n_readings(LOOKBACK)

    if len(prior_readings) < LOOKBACK:
        pad_row = prior_readings[-1] if prior_readings else {"features": blank, "energy_actual_j": 0.0}
        prior_readings = [pad_row] * (LOOKBACK - len(prior_readings)) + prior_readings

    # Feature rows and their actual energy values (used for lag computation)
    seed_features = [
        {f: float(r["features"].get(f, 0.0)) for f in ENERGY_FEATURES}
        for r in prior_readings
    ]
    seed_energies = [
        float(r.get("energy_actual_j") or 0.0)
        for r in prior_readings
    ]

    predicted_energies: list[float] = []   # grows to 24
    forecast_features:  list[dict]  = []   # full_feats rows for hours 0..h-1

    load_forecast_kwh:  list[float] = []
    solar_forecast_kwh: list[float] = []

    for h in range(24):
        dt = datetime(target_date.year, target_date.month, target_date.day, h)
        sensor_feats = simulator.get_reading(dt)
        solar_feats  = simulator.get_solar_features(dt)

        # ── Lag feature computation ────────────────────────────────────────────
        def _lag(offset: int) -> float:
            """Return energy (Joules) from `offset` hours before hour h."""
            idx = h - offset          # index into predicted_energies if >= 0
            if idx >= 0:
                return predicted_energies[idx]
            # idx < 0: look into the seeded energy values
            seed_idx = len(seed_energies) + idx   # idx is negative
            return seed_energies[seed_idx] if 0 <= seed_idx < len(seed_energies) else 0.0

        full_feats = {f: float(sensor_feats.get(f, 0.0)) for f in ENERGY_FEATURES}
        full_feats["energy_lag_1h"]  = _lag(1)
        full_feats["energy_lag_2h"]  = _lag(2)
        full_feats["energy_lag_3h"]  = _lag(3)
        full_feats["energy_lag_24h"] = _lag(24)

        # ── Build predict window: last 24 rows of (seed + forecast + current) ─
        combined      = seed_features + forecast_features + [full_feats]
        predict_window = combined[-LOOKBACK:]
        if len(predict_window) < LOOKBACK:
            predict_window = [dict(blank)] * (LOOKBACK - len(predict_window)) + predict_window

        energy_j = models.predict_energy(predict_window)
        if simulator.building_status(dt) == "closed":
            energy_j = 0.0
        solar_w  = models.predict_solar(solar_feats)

        predicted_energies.append(energy_j)
        forecast_features.append(full_feats)

        load_forecast_kwh.append(round(energy_j * J_TO_KWH, 4))
        solar_forecast_kwh.append(round(solar_w / 1000.0, 4))

        db.upsert_prediction(date_str, h, energy_j, solar_w, full_feats)

    logger.info(
        "24h forecast for %s: total load=%.2f kWh, solar=%.2f kWh",
        date_str, sum(load_forecast_kwh), sum(solar_forecast_kwh),
    )
    return {
        "date":             date_str,
        "load_forecast":    load_forecast_kwh,
        "solar_forecast":   solar_forecast_kwh,
        "load_actual":      None,
        "solar_actual":     None,
        "accuracy":         {"r2": 0.0, "mae": 0.0, "mase": 0.0},
    }
