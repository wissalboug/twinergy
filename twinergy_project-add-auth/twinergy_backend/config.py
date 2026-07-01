"""Central configuration — all paths, constants, and tariff tables."""
import os
import json

# ── Directories ──────────────────────────────────────────────────────────────
BASE_DIR    = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)

# ── Model / data paths ────────────────────────────────────────────────────────
ENERGY_MODEL_PATH  = os.path.join(PROJECT_ROOT, "models", "best_model.keras")
SOLAR_MODEL_PATH   = os.path.join(PROJECT_ROOT, "models", "best_solar_lstm.keras")
SCALER_X_PATH      = os.path.join(PROJECT_ROOT, "models", "scaler_X.pkl")
SCALER_Y_PATH      = os.path.join(PROJECT_ROOT, "models", "scaler_y.pkl")
FEATURES_PATH      = os.path.join(PROJECT_ROOT, "models", "features.json")
DATASET_PATH       = os.path.join(PROJECT_ROOT, "data", "existing_dataset.csv")
DATABASE_PATH      = os.path.join(BASE_DIR, "twinergy.db")

# Optional solar scalers (may not exist — auto-detected at runtime)
SCALER_X_SOLAR_PATH = os.path.join(PROJECT_ROOT, "models", "scaler_X_solar.pkl")
SCALER_Y_SOLAR_PATH = os.path.join(PROJECT_ROOT, "models", "scaler_y_solar.pkl")

# ── Energy model constants ────────────────────────────────────────────────────
LOOKBACK       = 24                   # timesteps in LSTM window
N_FEATURES     = 25                   # features per timestep
ENERGY_MAX_J   = 127_017_694          # scaler data_max_ (Joules)
J_TO_KWH       = 1.0 / 3_600_000     # Joules → kWh

# ── Building metadata ─────────────────────────────────────────────────────────
FLOOR_AREA_M2  = 354.89
BUILDING_NAME  = "Amphitheater"
UNIVERSITY     = "University Constantine 2"

# ── Solar panel system ────────────────────────────────────────────────────────
SOLAR_PEAK_KW  = 20.0                 # installed peak power (kWp)
SOLAR_PEAK_W   = SOLAR_PEAK_KW * 1000

# Features used by the solar LSTM (no solar_features.json found in models/)
DEFAULT_SOLAR_FEATURES = [
    "hour",
    "month",
    "Site Outdoor Air Drybulb Temperature [C]",
    "Site Diffuse Solar Radiation Rate per Area [W/m2]",
    "Site Direct Solar Radiation Rate per Area [W/m2]",
    "Zone Air Relative Humidity [%]",
    "Zone Mean Air Temperature [C]",
    "Face11 Surface Outside Face Temperature [C]",
    "Face7 Surface Outside Face Temperature [C]",
    "Face1 Surface Outside Face Temperature [C]",
]

# ── Battery (BESS) ────────────────────────────────────────────────────────────
BATTERY = {
    "capacity_kwh":   50.0,
    "max_power_kw":   10.0,
    "efficiency":     0.95,
    "soc_min":        0.10,
    "soc_max":        0.90,
    "initial_soc":    0.50,
}

# ── Tarif 41 (SONELGAZ) ───────────────────────────────────────────────────────
PRICE_NUIT    = 1.0240   # DA/kWh  hours 0-5, 23
PRICE_PLEINES = 1.9376   # DA/kWh  hours 6-16, 21-22
PRICE_POINTE  = 8.7202   # DA/kWh  hours 17-20

ELECTRICITY_PRICE = [
    PRICE_NUIT,    # h=0
    PRICE_NUIT,    # h=1
    PRICE_NUIT,    # h=2
    PRICE_NUIT,    # h=3
    PRICE_NUIT,    # h=4
    PRICE_NUIT,    # h=5
    PRICE_PLEINES, # h=6
    PRICE_PLEINES, # h=7
    PRICE_PLEINES, # h=8
    PRICE_PLEINES, # h=9
    PRICE_PLEINES, # h=10
    PRICE_PLEINES, # h=11
    PRICE_PLEINES, # h=12
    PRICE_PLEINES, # h=13
    PRICE_PLEINES, # h=14
    PRICE_PLEINES, # h=15
    PRICE_PLEINES, # h=16
    PRICE_POINTE,  # h=17
    PRICE_POINTE,  # h=18
    PRICE_POINTE,  # h=19
    PRICE_POINTE,  # h=20
    PRICE_PLEINES, # h=21
    PRICE_PLEINES, # h=22
    PRICE_NUIT,    # h=23
]

# Load energy feature names once at import time
with open(FEATURES_PATH, "r") as _f:
    ENERGY_FEATURES: list[str] = json.load(_f)

# Non-lag energy features (safe to read from sensor / dataset)
LAG_FEATURES = {"energy_lag_1h", "energy_lag_2h", "energy_lag_3h", "energy_lag_24h"}
SENSOR_FEATURES = [f for f in ENERGY_FEATURES if f not in LAG_FEATURES]
