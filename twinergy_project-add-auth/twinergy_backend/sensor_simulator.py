"""
Simulates sensor readings by sampling from the historical dataset.
For each (hour, month) pair, randomly picks a matching row and returns
the non-lag feature values. Lag features are filled by prediction_service.
"""
import logging
import random
import time
from datetime import datetime

import pandas as pd

import demo_state
from config import DATASET_PATH, SENSOR_FEATURES, DEFAULT_SOLAR_FEATURES

logger = logging.getLogger(__name__)

# Months considered summer vacation (building closed) — June/July/August
_SUMMER_MONTHS = {6, 7, 8}
# Occupied hours (building in use)
_OCCUPIED_HOURS = set(range(8, 18))  # 08:00 – 17:59


class SensorSimulator:
    def __init__(self) -> None:
        self._df: pd.DataFrame | None = None

    def load(self) -> None:
        logger.info("Loading dataset for sensor simulation...")
        df = pd.read_csv(DATASET_PATH, parse_dates=["Timestamp"])
        # Keep only rows with meaningful sensor data
        self._df = df[df["Total Building Energy [J]"] >= 0].copy()
        logger.info("Sensor simulator ready (%d rows loaded).", len(self._df))

    # ── Non-lag sensor features ────────────────────────────────────────────────

    def get_reading(self, dt: datetime) -> dict:
        """
        Return a dict with all SENSOR_FEATURES (no lag features) for the given
        datetime by sampling a matching row from the dataset.
        """
        h = dt.hour
        m = dt.month
        sub = self._df[(self._df["hour"] == h) & (self._df["month"] == m)]

        # In demo mode restrict to occupied non-holiday rows so the LSTM never
        # receives a zero-occupancy row and predicts 0 kWh unexpectedly.
        if demo_state.is_enabled() and not sub.empty:
            strict = sub[
                (sub["Zone People Occupant Count []"] > 0) &
                (sub["Is_Holiday"] == 0)
            ]
            if not strict.empty:
                sub = strict

        if sub.empty:
            sub = self._df[self._df["month"] == m]
        if sub.empty:
            sub = self._df

        random.seed(int(time.time()))
        row = sub.sample(1, random_state=None).iloc[0]
        features = {f: float(row[f]) for f in SENSOR_FEATURES if f in row.index}
        return features

    # ── Solar features ─────────────────────────────────────────────────────────

    def get_solar_features(self, dt: datetime) -> dict:
        """
        Return a dict with DEFAULT_SOLAR_FEATURES for the given datetime.
        'hour' and 'month' are injected from dt; others sampled from dataset.
        """
        h = dt.hour
        m = dt.month
        sub = self._df[(self._df["hour"] == h) & (self._df["month"] == m)]
        if sub.empty:
            sub = self._df[self._df["month"] == m]
        if sub.empty:
            sub = self._df

        random.seed(int(time.time()))
        row = sub.sample(1, random_state=None).iloc[0]
        features: dict = {"hour": float(h), "month": float(m)}
        for f in DEFAULT_SOLAR_FEATURES:
            if f in ("hour", "month"):
                continue
            features[f] = float(row[f]) if f in row.index else 0.0
        return features

    # ── Helpers ───────────────────────────────────────────────────────────────

    def is_holiday(self, dt: datetime) -> bool:
        """Simple holiday detection: weekends (Fri/Sat in Algeria) + summer months."""
        return dt.weekday() in (4, 5) or dt.month in _SUMMER_MONTHS

    def building_status(self, dt: datetime) -> str:
        occupied = (
            dt.hour in _OCCUPIED_HOURS
            and not self.is_holiday(dt)
        )
        return "occupied" if occupied else "closed"

    def outdoor_temp(self, dt: datetime) -> float:
        """Return outdoor temperature; in demo mode adds ±1.5°C variation every 2 min."""
        h, m = dt.hour, dt.month
        sub = self._df[(self._df["hour"] == h) & (self._df["month"] == m)]
        if sub.empty:
            sub = self._df[self._df["month"] == m]
        if sub.empty:
            return 20.0
        col = "Site Outdoor Air Drybulb Temperature [C]"
        base = round(float(sub[col].mean()), 1)
        if demo_state.is_enabled():
            # Seed changes every 120 s so the value is stable within a poll cycle
            # but visibly different after the scheduler next fires.
            rng = random.Random(int(time.time() // 120))
            return round(base + rng.uniform(-1.5, 1.5), 1)
        return base


# Singleton
simulator = SensorSimulator()
