"""
Seed 30 days of historical data (2025-01-01 to 2025-01-30) into the database.
Reads the 2025-January slice of the dataset, builds proper LSTM context windows
with correct lag features, runs predictions, and stores results in both
sensor_readings and predictions tables.

Run from twinergy_backend/:
    python seed_history.py
"""
import sys
import os

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
os.chdir(SCRIPT_DIR)

import logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s %(levelname)s: %(message)s',
    datefmt='%H:%M:%S',
)
logger = logging.getLogger(__name__)

import pandas as pd
from datetime import datetime

from config import (
    DATASET_PATH, ENERGY_FEATURES, LOOKBACK,
    DEFAULT_SOLAR_FEATURES,
)
import database as db
from models_loader import models


# Lag feature names as they appear in ENERGY_FEATURES
_LAG_MAP = {
    'energy_lag_1h':  1,
    'energy_lag_2h':  2,
    'energy_lag_3h':  3,
    'energy_lag_24h': 24,
}
_LAG_COLS = {name for name in _LAG_MAP if name in ENERGY_FEATURES}
_ENERGY_COL = 'Total Building Energy [J]'


def build_window(df_sorted: pd.DataFrame, abs_idx: int) -> list[dict]:
    """
    Build a LOOKBACK=24 context window ending at abs_idx (inclusive).
    Lag features are computed from actual dataset energy values.
    Returns list of 24 dicts ordered oldest -> newest.
    """
    start = max(0, abs_idx - LOOKBACK + 1)
    rows = df_sorted.iloc[start : abs_idx + 1]

    window = []
    for local_i, (_, row) in enumerate(rows.iterrows()):
        global_i = start + local_i
        feat = {f: float(row[f]) if f in row.index else 0.0 for f in ENERGY_FEATURES}
        for lag_name, offset in _LAG_MAP.items():
            if lag_name in _LAG_COLS:
                src_i = global_i - offset
                feat[lag_name] = (
                    float(df_sorted.iloc[src_i][_ENERGY_COL])
                    if src_i >= 0 else 0.0
                )
        window.append(feat)

    # Pad at the front if window is shorter than LOOKBACK (only for very first rows)
    while len(window) < LOOKBACK:
        window.insert(0, window[0].copy() if window else {f: 0.0 for f in ENERGY_FEATURES})

    return window


def solar_features_for_row(row: pd.Series, month: int, hour: int) -> dict:
    feats: dict = {}
    for f in DEFAULT_SOLAR_FEATURES:
        if f == 'hour':
            feats[f] = float(hour)
        elif f == 'month':
            feats[f] = float(month)
        else:
            feats[f] = float(row[f]) if f in row.index else 0.0
    return feats


def main() -> None:
    logger.info("Loading ML models (this may take ~30s)...")
    models.load_all()
    logger.info("Models loaded.")

    logger.info("Reading dataset...")
    df = pd.read_csv(DATASET_PATH, parse_dates=['Timestamp'])
    df['hour']  = df['Timestamp'].dt.hour
    df['month'] = df['Timestamp'].dt.month
    df['day']   = df['Timestamp'].dt.day

    jan25 = (
        df[(df['sim_year'] == 2025) & (df['month'] == 1) & (df['day'] <= 30)]
        .sort_values('Timestamp')
        .reset_index(drop=True)
    )
    logger.info("Dataset slice: %d rows (2025-01-01 to 2025-01-30)", len(jan25))

    db.init_db()

    seeded_days = 0
    total_rows  = 0

    for day_num in range(1, 31):
        date_str = f"2025-01-{day_num:02d}"
        day_mask = jan25['day'] == day_num
        day_df   = jan25[day_mask]

        if day_df.empty:
            logger.warning("No rows found for %s — skipping", date_str)
            continue

        hours_done = 0
        for h in range(24):
            hr_df = day_df[day_df['hour'] == h]
            if hr_df.empty:
                continue

            abs_idx = hr_df.index[0]       # position in jan25
            row     = hr_df.iloc[0]
            ts      = datetime(2025, 1, day_num, h, 0, 0)

            # Build proper 24-step window and predict energy
            window       = build_window(jan25, abs_idx)
            energy_j_pred = models.predict_energy(window)

            # Predict solar for this hour
            sol_feats = solar_features_for_row(row, month=1, hour=h)
            solar_w   = models.predict_solar(sol_feats)

            # Actual energy from simulation dataset (stored in sensor_readings)
            energy_actual_j = float(row.get(_ENERGY_COL, 0.0))

            # Feature dict for storage (no lag features — those are derived)
            features = {f: float(row[f]) if f in row.index else 0.0 for f in ENERGY_FEATURES}

            db.insert_reading(ts, features, energy_actual_j)
            db.upsert_prediction(date_str, h, energy_j_pred, solar_w, features)

            hours_done += 1
            total_rows += 1

        seeded_days += 1
        logger.info(
            "[%d/30] %s seeded — %d hours, energy sample: %.2f kWh (actual) / %.2f kWh (pred)",
            seeded_days, date_str, hours_done,
            energy_actual_j / 3_600_000,
            energy_j_pred   / 3_600_000,
        )

    history = db.get_history_days(30)
    logger.info(
        "Done. %d readings inserted. History page will show %d days.",
        total_rows, len(history),
    )


if __name__ == '__main__':
    main()
