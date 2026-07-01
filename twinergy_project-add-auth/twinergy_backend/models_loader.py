"""Loads all ML models once at startup and exposes prediction helpers."""
import os
import logging
import numpy as np
import joblib

from config import (
    ENERGY_MODEL_PATH, SOLAR_MODEL_PATH,
    SCALER_X_PATH, SCALER_Y_PATH,
    SCALER_X_SOLAR_PATH, SCALER_Y_SOLAR_PATH,
    ENERGY_FEATURES, DEFAULT_SOLAR_FEATURES,
    LOOKBACK, N_FEATURES,
    ENERGY_MAX_J, SOLAR_PEAK_W,
    DATASET_PATH,
)

logger = logging.getLogger(__name__)


class ModelsLoader:
    def __init__(self) -> None:
        self.energy_model  = None
        self.solar_model   = None
        self.scaler_X      = None
        self.scaler_y      = None
        self.scaler_X_solar = None
        self.scaler_y_solar = None
        self.solar_features = DEFAULT_SOLAR_FEATURES
        self._solar_scale: float = 1.0   # auto-detected multiplier

    def load_all(self) -> None:
        """Load all models and scalers. Call once at application startup."""
        import tensorflow as tf

        logger.info("Loading energy LSTM model...")
        self.energy_model = tf.keras.models.load_model(ENERGY_MODEL_PATH, compile=False)

        logger.info("Loading solar LSTM model...")
        self.solar_model = tf.keras.models.load_model(SOLAR_MODEL_PATH, compile=False)

        logger.info("Loading energy scalers...")
        self.scaler_X = joblib.load(SCALER_X_PATH)
        self.scaler_y = joblib.load(SCALER_Y_PATH)

        # Optional solar scalers
        if os.path.exists(SCALER_X_SOLAR_PATH):
            self.scaler_X_solar = joblib.load(SCALER_X_SOLAR_PATH)
            logger.info("Solar scaler_X loaded.")
        if os.path.exists(SCALER_Y_SOLAR_PATH):
            self.scaler_y_solar = joblib.load(SCALER_Y_SOLAR_PATH)
            logger.info("Solar scaler_y loaded.")

        # If solar input scaler is missing, fit one from the dataset so features
        # are normalised before reaching the LSTM (without this the model receives
        # raw values like 850 W/m² and saturates, producing a constant output).
        if self.scaler_X_solar is None:
            logger.info("Solar scaler_X missing — fitting MinMaxScaler from dataset...")
            import pandas as pd
            from sklearn.preprocessing import MinMaxScaler
            df_solar = pd.read_csv(DATASET_PATH, parse_dates=["Timestamp"])
            if "hour" not in df_solar.columns:
                df_solar["hour"] = df_solar["Timestamp"].dt.hour
            if "month" not in df_solar.columns:
                df_solar["month"] = df_solar["Timestamp"].dt.month
            valid_feats = [f for f in self.solar_features if f in df_solar.columns]
            if valid_feats:
                self.scaler_X_solar = MinMaxScaler()
                self.scaler_X_solar.fit(df_solar[valid_feats].values)
                try:
                    joblib.dump(self.scaler_X_solar, SCALER_X_SOLAR_PATH)
                    logger.info("Solar scaler_X saved to %s", SCALER_X_SOLAR_PATH)
                except Exception as exc:
                    logger.warning("Could not save solar scaler: %s", exc)

        self._solar_scale = self._detect_solar_scale()
        logger.info(
            "All models loaded. Solar output scale factor = %.2f", self._solar_scale
        )

    def _detect_solar_scale(self) -> float:
        """
        Run a summer-noon test prediction to auto-detect whether the solar model
        returns a normalised value in [0,1] or raw kW/W.
        """
        # Sunny summer noon — should produce near-peak output
        test_vals = {
            "hour":                                        12.0,
            "month":                                        7.0,
            "Site Outdoor Air Drybulb Temperature [C]":   35.0,
            "Site Diffuse Solar Radiation Rate per Area [W/m2]": 150.0,
            "Site Direct Solar Radiation Rate per Area [W/m2]":  850.0,
            "Zone Air Relative Humidity [%]":              30.0,
            "Zone Mean Air Temperature [C]":               28.0,
            "Face11 Surface Outside Face Temperature [C]": 50.0,
            "Face7 Surface Outside Face Temperature [C]":  48.0,
            "Face1 Surface Outside Face Temperature [C]":  45.0,
        }
        x = np.array([[test_vals.get(f, 0.0) for f in self.solar_features]],
                     dtype=np.float32)
        if self.scaler_X_solar is not None:
            x = self.scaler_X_solar.transform(x)
        x = x.reshape(1, 1, len(self.solar_features))
        raw = float(self.solar_model.predict(x, verbose=0)[0][0])

        if self.scaler_y_solar is not None:
            raw = float(self.scaler_y_solar.inverse_transform([[raw]])[0][0])
            return 1.0  # already in natural units after inverse transform

        # Heuristic: normalised [0,1] → scale to Watts
        if -0.1 <= raw <= 1.1:
            return SOLAR_PEAK_W          # multiply to get Watts
        elif raw <= 100.0:
            return 1000.0                # likely kW → convert to W
        else:
            return 1.0                   # already in Watts

    # ── Energy prediction ──────────────────────────────────────────────────────

    def predict_energy(self, window_features: list[dict]) -> float:
        """
        Predict energy for the current hour.

        window_features: list of LOOKBACK dicts, each containing all ENERGY_FEATURES.
                         Ordered oldest → newest.
        Returns: energy in Joules (float, clipped ≥ 0).
        """
        import pandas as pd

        df = pd.DataFrame(window_features)[ENERGY_FEATURES].astype(float)
        X_scaled = self.scaler_X.transform(df.values)           # (24, 25)
        X_input  = X_scaled.reshape(1, LOOKBACK, N_FEATURES)    # (1, 24, 25)

        y_norm = float(self.energy_model.predict(X_input, verbose=0)[0][0])
        y_j    = float(self.scaler_y.inverse_transform([[y_norm]])[0][0])
        return max(0.0, y_j)

    # ── Solar prediction ───────────────────────────────────────────────────────

    def predict_solar(self, features: dict) -> float:
        """
        Predict solar generation for one hour.

        features: dict containing all DEFAULT_SOLAR_FEATURES.
        Returns: solar power in Watts (float, clipped [0, SOLAR_PEAK_W]).
        """
        x = np.array([[features.get(f, 0.0) for f in self.solar_features]],
                     dtype=np.float32)
        if self.scaler_X_solar is not None:
            x = self.scaler_X_solar.transform(x)
        x = x.reshape(1, 1, len(self.solar_features))

        raw = float(self.solar_model.predict(x, verbose=0)[0][0])

        if self.scaler_y_solar is not None:
            raw = float(self.scaler_y_solar.inverse_transform([[raw]])[0][0])
            result = raw
        else:
            result = raw * self._solar_scale

        return float(np.clip(result, 0.0, SOLAR_PEAK_W))


# Singleton — shared across all modules
models = ModelsLoader()
