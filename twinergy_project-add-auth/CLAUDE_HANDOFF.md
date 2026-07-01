# Twinergy — Complete Handoff Document
*Generated: 2026-06-06 | Last updated: 2026-06-12 (2) | Branch: master*

---

## 1. Project Overview

Twinergy is a digital twin dashboard for the amphitheater at University Constantine 2 (Ali Menjeli campus).  
It uses an LSTM model for energy/solar forecasting and a PuLP MILP optimizer to minimize daily electricity cost under SONELGAZ Tarif 41.

**Stack**
- Backend: FastAPI + SQLite (Python — Anaconda env)
- Frontend: React 19 + TypeScript 6 + Vite 8
- ML: TensorFlow/Keras LSTM models
- Optimizer: PuLP + CBC (MILP)
- Charts: Chart.js via react-chartjs-2

---

## 2. Complete File List

```
twinergy_project/
│
├── CLAUDE_HANDOFF.md               ← this file
│
├── data/
│   └── existing_dataset.csv        ← EnergyPlus simulation data (Timestamp, 25 features, Total Building Energy [J])
│
├── models/
│   ├── best_model.keras            ← Energy LSTM  | input: (batch, 24, 25) | output: energy [J] (normalized)
│   ├── best_solar_lstm.keras       ← Solar LSTM   | input: (batch, 1, 10)  | output: raw float (scale auto-detected)
│   ├── solar_lstm_final.keras      ← Alternate solar model (not used by config; best_solar_lstm.keras is used)
│   ├── scaler_X.pkl                ← sklearn StandardScaler for energy model input features
│   ├── scaler_y.pkl                ← sklearn StandardScaler for energy model output (Joules)
│   ├── features.json               ← Ordered list of 25 ENERGY_FEATURES (loaded by config.py at import time)
│   ├── hyperparameters.json        ← LSTM hyperparams (informational; not loaded at runtime)
│   └── solar_lstm_results.png      ← Training result plot (informational)
│   [Optional — may not exist]
│   ├── scaler_X_solar.pkl          ← Solar model input scaler (auto-detected; falls back to heuristic)
│   └── scaler_y_solar.pkl          ← Solar model output scaler (auto-detected; falls back to heuristic)
│
├── optimization/
│   └── optimization.py             ← Standalone + importable PuLP MILP solver
│
└── twinergy_backend/
    ├── main.py                     ← FastAPI app, CORS ("*"), router registration, startup sequence
    ├── config.py                   ← All constants: paths, ENERGY_FEATURES, LOOKBACK=24, tariff prices, BATTERY dict
    ├── database.py                 ← SQLite CRUD: init_db(), seed_initial_data(), get_history_days(), upsert_*()
    ├── models_loader.py            ← ModelsLoader class: load_all(), predict_energy(), predict_solar(); singleton `models`
    ├── sensor_simulator.py         ← SensorSimulator: get_reading(), get_solar_features(), building_status(); singleton `simulator`
    ├── prediction_service.py       ← run_hourly_prediction(), run_24h_forecast() — autoregressive 24-step chain
    ├── optimization_service.py     ← run_and_store(), get_for_date() — wraps optimization.py, maps to TS contract
    ├── alert_engine.py             ← Contextual alerts: peak demand, week-over-week change, solar surplus
    ├── scheduler.py                ← APScheduler: hourly job (predict + alerts) + daily@06:00 (forecast + optimize)
    ├── twinergy.db                 ← SQLite database (created at first startup, WAL mode)
    └── routers/
        ├── __init__.py
        ├── dashboard.py            ← GET /api/dashboard
        ├── forecast.py             ← GET /api/forecast/energy|solar|net  (all support ?date=YYYY-MM-DD)
        ├── history.py              ← GET /api/history?days=N  (N: 1–365)
        ├── optimization.py         ← GET /api/optimization?date=YYYY-MM-DD
        ├── alerts.py               ← GET /api/alerts  |  POST /api/alerts/{id}/resolve
        └── sensors.py              ← POST /api/sensors/ingest

frontend/
├── package.json                    ← React 19, Vite 8, TypeScript ~6.0.2, Chart.js 4, react-router-dom 7
├── vite.config.ts
├── tsconfig.json / tsconfig.app.json  ← strict: true, noUnusedLocals: true, noUnusedParameters: true
├── index.html
└── src/
    ├── main.tsx                    ← ReactDOM.createRoot entry point
    ├── App.tsx                     ← SettingsProvider > BrowserRouter > Sidebar + Routes
    ├── config.ts                   ← API_BASE='http://localhost:8000', USE_MOCK=true  ← CHANGE ME
    ├── index.css
    ├── context/
    │   └── SettingsContext.tsx     ← 14-setting typed context; auto-persists to localStorage 'twinergy_settings'
    ├── services/
    │   └── api.ts                  ← 7 typed async functions → real backend (always; ignores USE_MOCK)
    ├── api/
    │   └── client.ts               ← USE_MOCK-aware functions (only Dashboard uses this file)
    ├── mock/
    │   └── mockData.ts             ← mockDashboard, mockForecast, mockOptimization, mockHistory
    ├── types/
    │   └── index.ts                ← TypeScript interfaces: ForecastResponse, OptimizationResponse, DashboardResponse, HistoryDay, Alert
    ├── lib/
    │   └── chartSetup.ts           ← Chart.js component registration (imported once in main.tsx)
    ├── assets/
    │   └── logo.png
    ├── components/
    │   ├── cards/
    │   │   ├── AlertPanel.tsx      ← Read-only alert list
    │   │   ├── AccuracyCard.tsx    ← Model accuracy metric card
    │   │   ├── ChartCard.tsx       ← Card wrapper with title + legend
    │   │   ├── DayCard.tsx         ← Day selector card (7-char day name, date, energy, temps)
    │   │   └── KPICard.tsx         ← KPI metric card (label, value, unit, badge, icon)
    │   ├── charts/
    │   │   ├── SOCChart.tsx        ← Battery SOC trajectory (Line)
    │   │   ├── BatteryChart.tsx    ← Charge/discharge bar chart (Bar)
    │   │   ├── EnergyStackChart.tsx← Stacked energy supply (Bar)
    │   │   └── CostCompareChart.tsx← Cost scenario comparison (Bar)
    │   ├── layout/
    │   │   ├── Sidebar.tsx         ← Nav links + building info from SettingsContext
    │   │   ├── LoadingScreen.tsx
    │   │   └── ErrorScreen.tsx
    │   └── pages/
    │       ├── Dashboard.tsx       ← KPI cards + hourly chart + alerts; auto-refresh polling
    │       ├── Forecast.tsx        ← Day cards (scrollable) + horizon buttons + hourly charts
    │       ├── Optimization.tsx    ← MILP schedule, SOC chart, cost comparison, hourly table
    │       ├── History.tsx         ← Filter buttons + daily bar chart + monthly trend + table
    │       └── Settings.tsx        ← All 14 settings, fully controlled inputs, useSettings()
```

---

## 3. How to Start the System

### Step 1 — Start the Backend

```cmd
cd C:\Users\laptop caba\Desktop\twinergy_project\twinergy_backend
C:\Users\laptop caba\anaconda3\python.exe -m uvicorn main:app --reload --port 8000
```

Startup sequence (automatic):
1. Load ML models (`best_model.keras`, `best_solar_lstm.keras`, scalers)
2. Init SQLite DB (`twinergy.db`)
3. Load dataset into `SensorSimulator`
4. Seed `sensor_readings` + `predictions` from last 24 non-zero rows of dataset
5. Run 24h forecast for today (if DB has < 24 rows for today)
6. Run MILP optimization for today (if not cached)
7. Run alert engine
8. Start APScheduler (hourly + daily@06:00)

Backend ready at:
- API: `http://localhost:8000`
- Swagger docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`

### Step 2 — Start the Frontend

```cmd
cd C:\Users\laptop caba\Desktop\twinergy_project\frontend
npm run dev
```

Frontend at: `http://localhost:5173`

**CRITICAL — Node.js version**: Vite 8 requires **Node.js 20.19+ or 22.12+**.  
The system was running Node.js 20.11.1 during development.  
`tsc -b` works with the old version, but `npm run dev` and `npm run build` fail.  
Upgrade to Node.js 22 LTS before running.

### Step 3 — Switch to Real Data (Optional but Recommended)

Edit [frontend/src/config.ts](frontend/src/config.ts):
```typescript
export const USE_MOCK = false  // was: true
```

This makes **Dashboard** use real backend data.  
Forecast, History, Optimization, and Settings already use real data regardless of this flag.

---

## 4. What Is Complete

### Backend
- [x] FastAPI with CORS allow_origins=["*"] (open — no auth)
- [x] SQLite with 4 tables: sensor_readings, predictions, optimization_results, alerts (WAL mode)
- [x] Initial data seeding from EnergyPlus dataset CSV
- [x] Energy LSTM model loading with sklearn scalers
- [x] Solar LSTM model loading with auto-detected output scale (normalized vs kW vs W)
- [x] Autoregressive 24-hour forecast for any date via `_ensure_forecast()`
- [x] Hourly prediction stored and scheduled by APScheduler
- [x] PuLP MILP battery optimization (CBC solver, binary vars for charge/discharge exclusivity)
- [x] Alert engine: peak demand, week-over-week change, solar surplus, pointe period warning
- [x] All 11 endpoints working and tested
- [x] History endpoint supports ?days=1 to ?days=365

### Frontend — Interactive Elements
- [x] **Dashboard**: 4 KPI cards (forecast total, current hour, outdoor temp, optimized cost)
- [x] **Dashboard**: Hourly energy chart (load / solar / grid import)
- [x] **Dashboard**: Conditional alert panel gated by `settings.showAlerts`
- [x] **Dashboard**: Auto-refresh polling every `settings.refreshInterval` seconds
- [x] **Dashboard**: "Last updated: HH:MM:SS" display
- [x] **Forecast**: Day cards — clicking a day re-fetches hourly chart for that ISO date
- [x] **Forecast**: Horizon buttons (7d / 14d / 1m) — 14d/1m fetches real history, shows scrollable cards
- [x] **Forecast**: 3 practical KPI cards (total kWh, peak hour, estimated cost in DA)
- [x] **Forecast**: Chart Y-axis shows "kWh" label
- [x] **History**: Filter buttons (week / month / semester / year) pass correct days to API
- [x] **History**: Chart title and KPI labels update dynamically per filter
- [x] **History**: Full daily accuracy table with MAE, R², quality badge
- [x] **Optimization**: Full MILP schedule table (24 rows × 10 columns)
- [x] **Optimization**: SOC trajectory chart, battery charge/discharge chart, energy stack, cost comparison
- [x] **Settings**: All 14 inputs controlled (previously broken: systemLosses, panelTilt — now fixed)
- [x] **Settings**: Auto-saves to localStorage on every change via SettingsContext
- [x] **Settings**: Language selector disabled with "Coming soon" label
- [x] **Settings**: Save button shows 2.5s "Saved!" feedback

### Settings Propagation (SettingsContext)
- [x] `building` + `location` → Sidebar bottom panel updates live
- [x] `showAlerts` → Dashboard AlertPanel conditionally rendered
- [x] `refreshInterval` → Dashboard polling interval (30s / 60s / 5m / 15m)
- [x] Auto-persists to localStorage key `'twinergy_settings'`
- [x] Loads and merges with DEFAULTS on first render

### TypeScript
- [x] `tsc -b` passes with zero errors on current codebase

---

## 5. What Still Needs to Be Done

### 5.1 Switch Dashboard to Real Data
**File**: [frontend/src/config.ts](frontend/src/config.ts)  
Change `USE_MOCK = true` → `USE_MOCK = false`.  
Dashboard currently renders mock data even when the backend is running.

### 5.2 Electron Desktop App (Not Started)
Current architecture: Python backend on port 8000, React frontend on port 5173.  
To package as a desktop app:

1. Install dependencies:
   ```cmd
   npm install --save-dev electron electron-builder
   ```

2. Create `electron/main.js`:
   - Spawn Python backend as a child process: `uvicorn main:app --port 8000`
   - Create `BrowserWindow` loading the Vite-built `dist/index.html`
   - Handle app lifecycle (quit event → kill Python child process)
   - Poll `http://localhost:8000/health` before showing the window (backend needs ~5s to load LSTM models)

3. Bundle Python:
   - Option A (simple): Require Anaconda installed on machine; use full Python path
   - Option B (standalone): Use PyInstaller to create `twinergy_backend.exe`
     ```cmd
     pip install pyinstaller
     pyinstaller --onefile --add-data "models;models" --add-data "data;data" twinergy_backend/main.py
     ```

4. Configure `electron-builder` in package.json for NSIS Windows installer

5. `API_BASE` in config.ts stays as `http://localhost:8000` (localhost sidecar pattern)

### 5.3 Remaining Unconnected Settings
These settings persist in localStorage but have no effect on the UI or backend:

| Setting | Status | Fix Required |
|---------|--------|--------------|
| `showTariffBands` | Saved, not used | Pass to Optimization.tsx; color chart backgrounds by tariff period |
| `chartAnimations` | Saved, not used | Pass `animation: settings.chartAnimations ? {} : false` to all Chart.js options |
| `pvCapacity` | Saved, not sent | Backend optimization uses hardcoded 20 kWp; add param to API |
| `batteryCapacity` | Saved, not sent | Backend uses hardcoded 50 kWh (`BATTERY` dict in config.py) |
| `batteryMaxPower` | Saved, not sent | Backend uses hardcoded 10 kW |
| `socMin` | Saved, not sent | Backend uses hardcoded 0.10 |
| `socMax` | Saved, not sent | Backend uses hardcoded 0.90 |

To wire battery/solar settings to the backend, `GET /api/optimization` would need to accept these as query params, and `optimization_service.run_and_store()` would need to forward them to `run_optimization()`.

### 5.4 Bugs Found During Code Review

**Bug 1 — "Peak generation" unit label wrong** (Cosmetic)  
File: [frontend/src/components/pages/Forecast.tsx](frontend/src/components/pages/Forecast.tsx), line ~439  
```typescript
value: `${Math.max(...fore.solar_forecast).toFixed(1)} kW`,
```
`solar_forecast` values are in kWh (1-hour intervals). The Y-axis was fixed but this stat strip still says "kW".  
Fix: change `kW` → `kWh`.

**Bug 2 — `SUN` card has energy=0 but occupied=true** (Data inconsistency)  
File: [frontend/src/components/pages/Forecast.tsx](frontend/src/components/pages/Forecast.tsx), line 23  
`BASE_WEEK[0]` (SUN Jan 12) has `energy: 0, occupied: true` — the card is clickable but shows zero energy.  
Fix: either set `occupied: false` (Sunday is a holiday in Algeria) or assign a realistic energy value.

**Bug 3 — `api/client.ts` endpoints are stale** (Does not affect current state — Dashboard uses USE_MOCK=true)  
File: [frontend/src/api/client.ts](frontend/src/api/client.ts)  
`fetchForecast()` calls `POST /api/forecast` and `fetchOptimization()` calls `POST /api/optimize` — these endpoints don't exist.  
Only `fetchDashboard()` is actually used by a page right now.  
If `USE_MOCK` is ever switched to false and these functions are called, they will 404.  
Fix: update stale endpoints to match real routes (GET /api/forecast/energy, GET /api/optimization).

**Bug 4 — AlertPanel has no dismiss buttons** (Feature gap)  
Alerts have `id` returned by `GET /api/alerts`, and `POST /api/alerts/{id}/resolve` exists on the backend.  
`AlertPanel.tsx` shows alerts as read-only. Users cannot dismiss them from the UI.

**Bug 5 — History "today" marker is hardcoded to index 6** (Cosmetic — only correct for 7-day view)  
File: [frontend/src/components/pages/History.tsx](frontend/src/components/pages/History.tsx), line ~374  
The `todayMarker` chart plugin highlights bar index 6 regardless of which filter is active.  
For month/semester/year views, index 6 is never "today".

**Bug 6 — Monthly trend chart in History uses hardcoded static data**  
File: [frontend/src/components/pages/History.tsx](frontend/src/components/pages/History.tsx), lines 26–31  
```typescript
const monthlyData = {
  labels: ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
  predicted: [310, 295, 280, 330, 340, 310, 290],
  actual:    [305, 300, 275, 325, 335, 308, 285],
}
```
This chart never changes regardless of API data. It is decorative/placeholder only.

### 5.5 Language Translation
Language selector is visually disabled with "Coming soon" label.  
No i18n infrastructure exists. To implement: add `react-i18next`, create translation JSON files for fr/en/ar, replace hardcoded strings.

---

## 6. Key Technical Details

### Python Environment
```
Interpreter : C:\Users\laptop caba\anaconda3\python.exe
Backend port: 8000
Frontend port: 5173
Database    : twinergy_backend/twinergy.db  (SQLite, WAL mode)
Timezone    : Africa/Algiers (set in APScheduler)
```

### Model Files (actual filenames from disk)
```
models/best_model.keras        ← Energy LSTM
models/best_solar_lstm.keras   ← Solar LSTM (primary)
models/solar_lstm_final.keras  ← Alternate solar model (not used)
models/scaler_X.pkl            ← Energy input scaler (StandardScaler, 25 features)
models/scaler_y.pkl            ← Energy output scaler (Joules)
models/features.json           ← Ordered list of the 25 ENERGY_FEATURES
models/hyperparameters.json    ← Informational; not loaded at runtime
models/scaler_X_solar.pkl      ← Optional solar input scaler (auto-detected)
models/scaler_y_solar.pkl      ← Optional solar output scaler (auto-detected)
```

### Model Shapes
```
Energy LSTM:
  Input  : (batch_size, 24, 25)   ← LOOKBACK=24, N_FEATURES=25
  Output : normalized float → inverse_transform via scaler_y → Joules
  Then   : energy_kwh = energy_j / 3_600_000

Solar LSTM:
  Input  : (batch_size, 1, 10)    ← 1 timestep, 10 DEFAULT_SOLAR_FEATURES
  Output : auto-scaled to Watts via _detect_solar_scale():
           - if scaler_y_solar exists: inverse_transform → natural units
           - elif output in [0,1]: multiply by SOLAR_PEAK_W (20,000 W)
           - elif output <= 100: multiply by 1000 (kW → W)
           - else: already in Watts
  Then   : solar_kwh = solar_w / 1000  (1-hour interval)
```

### The 25 ENERGY_FEATURES
Loaded at import time from `models/features.json`.  
Includes time features (hour, day_of_week, month, is_weekend, is_occupied),  
climate features (outdoor_temp, humidity, solar_radiation, wind_speed, cloud_cover),  
setpoints (heating_setpoint, cooling_setpoint, occupancy_count, equipment_load, lighting_load),  
and 4 lag features (energy_lag_1h, energy_lag_2h, energy_lag_3h, energy_lag_24h).  
Lag features are filled by prediction_service at runtime; the other 21 come from SensorSimulator.

### All API Endpoints
```
GET  /health                          → {status, time, models}
GET  /api/dashboard                   → DashboardResponse (forecast + optimization + alerts combined)
GET  /api/forecast/energy?date=YYYY-MM-DD  → ForecastResponse (load + solar 24h arrays)
GET  /api/forecast/solar?date=YYYY-MM-DD   → {date, solar_forecast: number[24]}
GET  /api/forecast/net?date=YYYY-MM-DD     → {date, net_load: number[24]}
GET  /api/history?days=N              → HistoryResponse  (N: 1–365; simulated actuals via noise seed)
GET  /api/optimization?date=YYYY-MM-DD→ OptimizationResponse (cached or runs MILP on demand)
GET  /api/alerts                      → Alert[] (id, type, message, created_at)
POST /api/alerts/{id}/resolve         → {status: "resolved", id}
POST /api/sensors/ingest              → Accept real sensor readings {timestamp, features, energy_actual_j}
```

Note: `/health` is at root, not `/api/health`. `api/client.ts` calls `/api/health` — this will 404 in real mode.

### SONELGAZ Tarif 41 (read-only — cannot be configured)
```
Nuit    (00h–05h, 23h):      1.0240 DA/kWh
Pleines (06h–16h, 21h–22h):  1.9376 DA/kWh
Pointe  (17h–20h):            8.7202 DA/kWh
```

### Battery System (hardcoded in both backend and frontend)
```
E_CAP        = 50.0 kWh   (total capacity)
P_BAT_MAX    = 10.0 kW    (max charge/discharge power)
η_charge     = 0.95
η_discharge  = 0.95
SOC_MIN      = 0.10       (10%)
SOC_MAX      = 0.90       (90%)
SOC_INITIAL  = 0.50       (50% — also enforced as terminal constraint: SOC[23] >= 0.50)
Usable       = 40 kWh     (0.80 × 50)
```

### Scheduler Jobs (APScheduler, Africa/Algiers timezone)
```
Hourly (minute=0):  run_hourly_prediction() + alert_engine.run()
Daily  (06:00):     run_24h_forecast() + run_and_store() + alert_engine.run() + clear_old_alerts()
```

### localStorage Keys (frontend)
```
'twinergy_settings'   → JSON blob of all 14 Settings  (SettingsContext)
```

### TypeScript Compiler Notes
```json
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true
}
```
`_`-prefix does **NOT** suppress `noUnusedLocals` in TypeScript 6.  
Dead code must be actually removed. Unused imports are build errors.

---

## 7. Known Limitations

1. **Summer months = zero energy**: `SensorSimulator._SUMMER_MONTHS = {7, 8}` (July, August).  
   The dataset has zero building energy in those months — the LSTM correctly predicts ~0 kWh.  
   For testing with realistic predictions, use dates in **January–May or September–November**.  
   (Note: the summary said June = summer; the actual code is July+August.)

2. **Dashboard shows mock data**: `USE_MOCK = true` in config.ts.  
   Dashboard fetches `mockDashboard` from mockData.ts, not the real backend.  
   All other pages (Forecast, History, Optimization) always call the real backend via `services/api.ts`.

3. **No real electricity meter**: History "actuals" are predicted values × (0.92 + rand×0.16), seeded by date hash.  
   This makes charts meaningful but is entirely synthetic.

4. **Autoregressive error accumulation**: The 24h forecast feeds each predicted value as a lag feature for the next hour.  
   Errors compound. Accuracy degrades for dates far from the training distribution.

5. **Single-day MILP**: Optimization solves one day at a time.  
   No multi-day lookahead. Battery always starts at SOC_INITIAL=0.50 every day.

6. **No authentication**: All endpoints open, no API keys, no CORS restriction (allow_origins=["*"]).  
   Do not deploy on a public or shared network.

7. **SQLite for single-user only**: WAL mode supports light concurrency but not multi-user production load.  
   For production: migrate to PostgreSQL.

8. **Vite 8 requires Node.js 20.19+ or 22.12+**:  
   Old Node.js (<20.19) causes `SyntaxError: The requested module 'node:util' does not provide an export named 'styleText'`.  
   `tsc -b` still works on old Node. Only `npm run dev` and `npm run build` fail.

9. **Settings → backend gap**: 5 settings (pvCapacity, batteryCapacity, batteryMaxPower, socMin, socMax) persist locally  
   but the optimization backend ignores them — it uses its own hardcoded `BATTERY` dict in `config.py`.  
   Changing them in Settings has no effect on actual optimization results.

10. **`api/client.ts` has stale endpoints**: `fetchForecast` (POST /api/forecast) and `fetchOptimization` (POST /api/optimize)  
    don't exist on the backend. These functions are not currently called by any page, but would break if wired up.

11. **`/health` vs `/api/health`**: The health endpoint is at `/health` (no `/api/` prefix).  
    `api/client.ts:checkBackendHealth()` calls `/api/health` — wrong path.

---

## 8. Session Updates — 2026-06-07 through 2026-06-12

### What was completed in these sessions

#### Electron Desktop App (was "Not Started" in §5.2 above)
- `frontend/electron/main.cjs` — spawns Python backend, waits for `/health`, opens `BrowserWindow`
- `frontend/package.json` — added `electron`, `electron-builder`, `electron:preview` script
- `SET ELECTRON_RUN_AS_NODE=` in the `.bat` launcher (must be cleared; Electron fails otherwise)

#### Demo Mode (entirely new feature)
New endpoint: `POST /api/demo/set` and `GET /api/demo/status` in `twinergy_backend/routers/demo.py`.  
Frontend: `DemoContext` (fetches status on mount, posts toggle to API).  
Backend: `demo_state.py` holds in-memory `_enabled + _demo_date`; resets on backend restart.  
`get_effective_datetime()` returns `datetime(2025, 1, 15, 10, 0)` when demo is ON.  
All date-sensitive code (dashboard, forecast, scheduler) calls `demo_state.get_effective_datetime()`.

#### USE_MOCK flag
`frontend/src/config.ts`: `USE_MOCK` was changed to `false` — Dashboard now uses real backend data.

#### Fixes to forecasting / dashboard accuracy
| # | Bug | Fix location |
|---|---|---|
| 1 | Forecast chart flat at 0 — timezone UTC day-shift (Algeria = UTC+1) | Forecast.tsx: `localIso()` helper, `demoDate` used directly as string |
| 2 | Forecast chart flat at 0 — stale zero predictions in DB from first seed run | forecast.py `_ensure_forecast`: re-run when `sum < 0.01` |
| 3 | Green actual line missing — `h < cutoff` excluded `DEMO_HOUR=10` | forecast.py: changed to `h <= cutoff`; demo fallback fills missing hours from predictions |
| 4 | Dashboard total 128.9 kWh — was summing all 24h | dashboard.py: `get_forecast_consumed_kwh(date_str, 24)` via SQL |
| 5 | Autoregressive error accumulation — bad hour-9 corrupted hours 10-23 | prediction_service.py: `_run_demo_forecast` with independent per-hour `_build_demo_window` |
| 6 | Demo forecast generated for wrong date (2026-06-12 = summer → 0 kWh) | Three-part fix below |
| 7 | Sidebar logo overflow on 200px sidebar | Sidebar.tsx: `width:'100%', maxWidth:'168px'` |
| 8 | ZeroDivisionError in MILP when building is closed (load=0) | optimization/optimization.py |

#### Critical demo date bug fix (2026-06-12) — three files changed

**Root cause**: `run_24h_forecast(target_date)` was called with `date.today()` (the real today = 2026-06-12, summer break) by callers that aren't demo-aware.  `_run_demo_forecast(date(2026,6,12))` then produced all-zero predictions because June is in `_SUMMER_MONTHS`.

**Fix 1 — `twinergy_backend/prediction_service.py`** (`run_24h_forecast`):
```python
if demo_state.is_enabled():
    # Ignore the caller's target_date — always use the demo date.
    demo_target = demo_state.get_effective_datetime().date()   # date(2025, 1, 15)
    return _run_demo_forecast(demo_target)
```

**Fix 2 — `twinergy_backend/routers/demo.py`** (`POST /api/demo/set`):
```python
# Use demo_state as source of truth (not req.date) to stay in sync with run_24h_forecast
target     = demo_state.get_effective_datetime().date()
target_str = target.strftime("%Y-%m-%d")
db_mod.delete_predictions_for_date(target_str)
ps.run_24h_forecast(target)
```

**Fix 3 — `twinergy_backend/routers/forecast.py`** (`_ensure_forecast`):
```python
def _ensure_forecast(target: date) -> list[dict]:
    if demo_state.is_enabled():
        # Redirect to the demo date.  Without this, the frontend's initial render
        # requests the real today (June 12) before the demo useEffect fires,
        # and _ensure_forecast would try to fill predictions for "2026-06-12"
        # while run_24h_forecast stores them under "2025-01-15" → mismatch → zeros.
        target = demo_state.get_effective_date()
    ...
```

### New database functions added

In `twinergy_backend/database.py`:
```python
def get_hourly_actuals_for_date(date_str: str) -> dict[int, float]:
    """AVG actual energy per hour from sensor_readings for a date → {hour: kWh}"""

def get_forecast_consumed_kwh(date_str: str, max_hour_exclusive: int) -> float:
    """SUM(energy_predicted_kwh) WHERE date=? AND hour<?  — used by dashboard"""

def delete_predictions_for_date(date_str: str) -> None:
    """DELETE FROM predictions WHERE date=?  — called on demo activation"""
```

### Updated limitations (corrections to §7 above)

- **Item 1 (summer months)**: The original handoff said `{7, 8}`.  Actual code: `_SUMMER_MONTHS = {6, 7, 8}` — June is also closed.  Use January–May or September–November for realistic predictions.
- **Item 2 (USE_MOCK)**: Fixed — `USE_MOCK = false` now; Dashboard fetches real backend data.
- **Item 4 (autoregressive error)**: Fixed by `_run_demo_forecast` independent per-hour windows.  Normal (non-demo) mode is still autoregressive.
- **Electron**: Completed — `electron/main.cjs` exists and works.

### Remaining issues after 2026-06-12 fixes

1. **LSTM prediction magnitudes in demo**: After the date fix the log must show  
   `"Demo 24h forecast 2025-01-15: total=XX.XX kWh per_hour=[...]"`.  
   Occupied hours (8–17) should be 3–5 kWh each.  If values are < 1 kWh, this is an LSTM model accuracy / generalisation issue, not a code bug.  The `_TYPICAL_OCCUPIED_J = 14_400_000` (4 kWh) seed in `_build_demo_window` is the only tuning lever short of retraining.

2. **Future horizon days in demo Forecast**: Clicking Jan 16+ in the day-card scroll currently returns Jan 15 data (because `_parse_date` and `_ensure_forecast` both redirect all demo requests to Jan 15).  To support multi-day demo horizon, generate predictions for the full horizon on demo activation and narrow the redirect guard.

3. **Demo state persistence across backend restart**: `demo_state` is in-memory.  After restart, the frontend's stored preference re-posts `POST /api/demo/set` on first render, re-generating the forecast — so this self-heals, but there is a brief flicker of non-demo data on the first load.

4. **Optimization not demo-aware**: `optimization_service.run_and_store(date.today())` is called at startup and from the dashboard fallback with the real today.  If a cached result for "2025-01-15" doesn't exist, the dashboard shows a zeroed optimization block.  Consider routing `date.today()` → demo date in the optimization service when demo is ON.

---

### Session 2026-06-12 (second pass) — additional fix

**Root cause of remaining wrong-date / zero values bug found**:

`_ensure_forecast` modified its LOCAL `target` variable when redirecting to the demo date.  Python passes `date` by value, so the redirect inside `_ensure_forecast` never propagated back to the caller (`forecast_energy`).  The caller's `target` variable still held the original wrong date (e.g. `date(2026, 6, 12)`), meaning:

- `date_str = "2026-06-12"` (wrong) — so the response `"date"` field was wrong
- `target == effective_date` comparison: `date(2026,6,12) != date(2025,1,15)` → fell into "future date" branch → `cutoff = 0` → `load_actual = [None × 24]` → **green line disappeared**
- `actuals_by_hour = db.get_hourly_actuals_for_date("2026-06-12")` — fetched from wrong date

**Fix applied**: moved the demo redirect into `_parse_date` in both `routers/forecast.py` and `routers/optimization.py`.  When demo mode is ON, `_parse_date` returns `demo_state.get_effective_date()` regardless of what string was passed.  This ensures `target` in every endpoint function is already the demo date before any downstream code runs.

```python
# routers/forecast.py and routers/optimization.py — _parse_date
def _parse_date(date_str: str | None) -> date:
    if date_str is None:
        return demo_state.get_effective_date()
    try:
        parsed = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=422, detail="date must be YYYY-MM-DD")
    if demo_state.is_enabled():
        return demo_state.get_effective_date()   # ← redirect here, not inside _ensure_forecast
    return parsed
```

The `_ensure_forecast` redirect is kept as belt-and-suspenders but is now redundant (it's never hit because `target` already equals the demo date by the time `_ensure_forecast` is called).

**Files changed in this pass**: `routers/forecast.py`, `routers/optimization.py`  
All four changed files compile clean: `python -m py_compile routers/forecast.py routers/demo.py routers/optimization.py prediction_service.py`

### Demo mode activation flow (complete, post-fix)

```
User toggles demo ON in Settings
  → DemoContext: POST /api/demo/set {enabled: true, date: "2025-01-15"}
  → demo.py: set_demo(True, "2025-01-15")  [in-memory]
  → target = get_effective_datetime().date()  → date(2025, 1, 15)
  → db.delete_predictions_for_date("2025-01-15")
  → ps.run_24h_forecast(target)
      → demo mode ON → _run_demo_forecast(date(2025, 1, 15))
          → for h in 0..23:
              building_status("2025-01-15 h") → "closed" (h<8 or h>=18) or "occupied"
              closed hours: energy_j = 0.0
              occupied hours: window = _build_demo_window(target, h) [24 rows, no chaining]
                              energy_j = models.predict_energy(window)
              db.upsert_prediction("2025-01-15", h, energy_j, solar_w, ...)
          → logger: "Demo 24h forecast 2025-01-15: total=XX.XX kWh per_hour=[...]"
  → frontend: Forecast.tsx useEffect → activeIsoDate = "2025-01-15"
  → GET /api/forecast/energy?date=2025-01-15
      → _ensure_forecast(date(2025,1,15))  [demo redirect → already "2025-01-15"]
          → db.get_predictions_for_date("2025-01-15")  → 24 rows with realistic values
      → load_actual filled for h=0..10 (demo fallback: predictions for unrecorded hours)
  → Chart renders with blue forecast curve + green actual line up to h=10
```
