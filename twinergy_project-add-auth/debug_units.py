"""
Debug unit chain for energy and solar predictions.
Run from project root with: python debug_units.py
"""
import sys, os
sys.path.insert(0, 'twinergy_backend')
os.chdir(os.path.dirname(os.path.abspath(__file__)))

import numpy as np
import pandas as pd
import joblib
import tensorflow as tf
tf.get_logger().setLevel('ERROR')

from config import (
    DATASET_PATH, ENERGY_FEATURES, SENSOR_FEATURES, LAG_FEATURES,
    DEFAULT_SOLAR_FEATURES, SCALER_X_PATH, SCALER_Y_PATH,
    ENERGY_MODEL_PATH, SOLAR_MODEL_PATH, SCALER_X_SOLAR_PATH,
    LOOKBACK, N_FEATURES, J_TO_KWH, SOLAR_PEAK_W, SOLAR_PEAK_KW,
)

df = pd.read_csv(DATASET_PATH, parse_dates=['Timestamp'])
df['hour']  = df['Timestamp'].dt.hour
df['month'] = df['Timestamp'].dt.month

energy_model = tf.keras.models.load_model(ENERGY_MODEL_PATH, compile=False)
solar_model  = tf.keras.models.load_model(SOLAR_MODEL_PATH,  compile=False)
scaler_X     = joblib.load(SCALER_X_PATH)
scaler_y     = joblib.load(SCALER_Y_PATH)
scaler_X_solar = joblib.load(SCALER_X_SOLAR_PATH)

OCC_COL  = 'Zone People Occupant Count []'
TEMP_COL = 'Site Outdoor Air Drybulb Temperature [C]'

print("=" * 70)
print("UNIT CHAIN ANALYSIS")
print("=" * 70)
print(f"scaler_y: data_min={scaler_y.data_min_[0]:.0f} J, data_max={scaler_y.data_max_[0]:.0f} J")
print(f"  data_max in kWh = {scaler_y.data_max_[0] * J_TO_KWH:.3f} kWh  <- max training row")
print(f"  J_TO_KWH = 1/3600000 = {J_TO_KWH}")
print(f"SOLAR_PEAK_W = {SOLAR_PEAK_W}")
print()

def predict_energy_full(row, month, hour, temp, occupied, df):
    """Full-day window energy prediction with debug output."""
    ts  = pd.Timestamp(row['Timestamp'])
    day = ts.normalize()
    prev_day = day - pd.Timedelta(days=1)
    prev_df = df[df['Timestamp'].dt.date == prev_day.date()].sort_values('Timestamp')
    curr_df = df[df['Timestamp'].dt.date == day.date()].sort_values('Timestamp')

    h = int(row['hour'])
    window = []
    if len(prev_df) == 24 and len(curr_df) == 24:
        parts = pd.concat([prev_df.iloc[h+1:], curr_df.iloc[:h+1]], ignore_index=True)
        if len(parts) == LOOKBACK:
            for _, wr in parts.iterrows():
                window.append({f: float(wr[f]) if f in wr.index else 0.0 for f in ENERGY_FEATURES})

    if len(window) != LOOKBACK:
        blank = {f: 0.0 for f in ENERGY_FEATURES}
        sv = {f: float(row[f]) for f in SENSOR_FEATURES if f in row.index}
        lv = {f: float(row[f]) for f in LAG_FEATURES if f in row.index}
        fb = {**blank, **sv, **lv}
        fb['month'] = float(month)
        window = [dict(fb) for _ in range(LOOKBACK)]

    # Override target hour
    window[-1][TEMP_COL]  = float(temp)
    window[-1][OCC_COL]   = 60.0 if occupied else 0.0
    window[-1]['Is_Holiday'] = 0.0
    window[-1]['month']   = float(month)

    df_w   = pd.DataFrame(window)[ENERGY_FEATURES].astype(float)
    X_sc   = scaler_X.transform(df_w.values)
    X_in   = X_sc.reshape(1, LOOKBACK, N_FEATURES)
    y_norm = float(energy_model.predict(X_in, verbose=0)[0][0])
    y_j    = float(scaler_y.inverse_transform([[y_norm]])[0][0])
    return y_norm, max(0.0, y_j)

def predict_solar_debug(row, month, hour, temp):
    solar_feats = {'hour': float(hour), 'month': float(month)}
    for f in DEFAULT_SOLAR_FEATURES:
        if f in ('hour', 'month'):
            continue
        solar_feats[f] = float(row[f]) if f in row.index else 0.0
    if TEMP_COL in solar_feats:
        solar_feats[TEMP_COL] = float(temp)

    x = np.array([[solar_feats.get(f, 0.0) for f in DEFAULT_SOLAR_FEATURES]], dtype=np.float32)
    x_sc = scaler_X_solar.transform(x)
    x_r  = x_sc.reshape(1, 1, len(DEFAULT_SOLAR_FEATURES))
    raw  = float(solar_model.predict(x_r, verbose=0)[0][0])
    solar_w = raw * SOLAR_PEAK_W
    direct  = solar_feats.get('Site Direct Solar Radiation Rate per Area [W/m2]', 0)
    diffuse = solar_feats.get('Site Diffuse Solar Radiation Rate per Area [W/m2]', 0)
    return raw, solar_w, direct, diffuse

def run_scenario_debug(month, hour, temp, occupied, label):
    print(f"\n{'='*60}")
    print(f"SCENARIO: {label}")

    sub = df[(df['month'] == month) & (df['hour'] == hour)]
    if sub.empty:
        print("  No rows found!"); return

    # Filter occupancy
    if occupied:
        occ = sub[sub[OCC_COL] > 0]
    else:
        occ = sub[sub[OCC_COL] == 0]
    if not occ.empty:
        sub = occ

    # Find row closest to temp
    idx  = (sub[TEMP_COL] - temp).abs().idxmin()
    row  = sub.loc[idx]

    print(f"  Matched row: {row['Timestamp']}")
    print(f"  Row temp={row[TEMP_COL]:.1f}degC  occ={row[OCC_COL]}")
    print(f"  Row actual energy={row['Total Building Energy [J]']:.0f} J"
          f" = {row['Total Building Energy [J]'] * J_TO_KWH:.3f} kWh")
    print(f"  Row lag_1h={row['energy_lag_1h']:.0f} J = {row['energy_lag_1h']*J_TO_KWH:.3f} kWh")

    # Energy debug
    y_norm, y_j = predict_energy_full(row, month, hour, temp, occupied, df)
    print(f"\n  --- ENERGY ---")
    print(f"  y_norm (model output):           {y_norm:.6f}  [0..1]")
    print(f"  y_j = scaler_y.inverse_transform: {y_j:.0f} J")
    print(f"  y_j * J_TO_KWH:                  {y_j * J_TO_KWH:.4f} kWh")

    # Solar debug
    raw, solar_w, direct, diffuse = predict_solar_debug(row, month, hour, temp)
    print(f"\n  --- SOLAR ---")
    print(f"  Row Direct irradiance:            {direct:.1f} W/m2")
    print(f"  Row Diffuse irradiance:           {diffuse:.1f} W/m2")
    print(f"  solar raw model output:           {raw:.6f}  [0..1]")
    print(f"  raw * SOLAR_PEAK_W ({SOLAR_PEAK_W}W):  {solar_w:.1f} W")
    print(f"  solar_w / 1000:                  {solar_w/1000:.3f} kWh")
    print()

run_scenario_debug(1,  10, 5.0,  True,  "Jan 10h 5degC Occupied")
run_scenario_debug(7,  14, 38.0, False, "Jul 14h 38degC Closed")
run_scenario_debug(4,  10, 18.0, False, "Apr 10h 18degC Holiday/Closed")
run_scenario_debug(5,  14, 32.0, True,  "May 14h 32degC Occupied")

print("\n" + "="*70)
print("ENERGY DISTRIBUTION for each scenario filter")
print("="*70)
for month, hour, temp, occ, label in [
    (1, 10, 5.0, True,  "Jan 10h ±5degC occupied"),
    (5, 14, 32.0, True, "May 14h ±5degC occupied"),
]:
    sub = df[(df['month'] == month) & (df['hour'] == hour)]
    sub = sub[sub[OCC_COL] > 0] if occ else sub[sub[OCC_COL] == 0]
    sub_t = sub[(sub[TEMP_COL] - temp).abs() <= 5]
    if sub_t.empty:
        sub_t = sub
    energies = sub_t['Total Building Energy [J]'] * J_TO_KWH
    print(f"\n{label}: {len(sub_t)} rows in ±5degC band")
    print(f"  p10={energies.quantile(0.10):.3f}  p25={energies.quantile(0.25):.3f}"
          f"  median={energies.median():.3f}  p75={energies.quantile(0.75):.3f}"
          f"  p90={energies.quantile(0.90):.3f} kWh")

print("\n" + "="*70)
print("SOLAR DISTRIBUTION for each month/hour")
print("="*70)
for month, hour, label in [(1, 10, "Jan 10h"), (7, 14, "Jul 14h"), (4, 10, "Apr 10h"), (5, 14, "May 14h")]:
    sub = df[(df['month'] == month) & (df['hour'] == hour)]
    d_col = 'Site Direct Solar Radiation Rate per Area [W/m2]'
    print(f"\n{label}: direct irradiance median={sub[d_col].median():.1f}"
          f"  p10={sub[d_col].quantile(0.10):.1f}"
          f"  p90={sub[d_col].quantile(0.90):.1f} W/m2")
