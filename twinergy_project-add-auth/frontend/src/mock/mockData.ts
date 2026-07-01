// src/mock/mockData.ts
import type {
  DashboardResponse,
  OptimizationResponse,
  ForecastResponse,
  HistoryResponse,
  TariffPeriod
} from '../types'

// ── Price constants (Tarif 41) ───────────────────────────────
const PRICE_NUIT    = 1.0240
const PRICE_PLEINES = 1.9376
const PRICE_POINTE  = 8.7202

// Exact price per hour (matching your Python code)
export const hourlyPrices: number[] = [
  PRICE_NUIT, PRICE_NUIT, PRICE_NUIT, PRICE_NUIT,
  PRICE_NUIT, PRICE_NUIT,
  PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES,
  PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES,
  PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES,
  PRICE_POINTE, PRICE_POINTE, PRICE_POINTE, PRICE_POINTE,
  PRICE_PLEINES, PRICE_PLEINES,
  PRICE_NUIT,
]

// Synthetic load profile — matches your Python Gaussian model
export const mockLoad: number[] = [
  6.1, 5.9, 6.2, 6.0, 6.3, 6.1,
  8.2, 11.4, 17.3, 22.1, 26.8, 28.9,
  29.4, 29.8, 27.6, 24.3, 19.7, 15.2,
  12.8, 10.4, 9.1, 8.3, 7.2, 6.4,
]

// Synthetic solar profile — matches your Python Gaussian model
export const mockSolar: number[] = [
  0, 0, 0, 0, 0, 0,
  0.4, 2.1, 5.8, 10.3, 15.2, 18.4,
  19.7, 19.3, 17.8, 13.9, 8.4, 3.1,
  0.6, 0, 0, 0, 0, 0,
]

// Optimization schedule — realistic MILP output
export const mockSchedule = hourlyPrices.map((price, t) => {
  const load    = mockLoad[t]
  const solar   = mockSolar[t]
  const netLoad = load - solar

  // Simplified rule-based mock (real values come from MILP)
  let charge = 0, discharge = 0, grid = 0, curtail = 0
  let b_charge: 0 | 1 = 0, b_discharge: 0 | 1 = 0

  if (t >= 0 && t <= 5) {
    // Night: charge from grid (cheap)
    charge = 5.0; b_charge = 1
    grid = Math.max(0, netLoad + charge)
  } else if (solar > load && t >= 6 && t <= 18) {
    // Solar surplus: charge battery
    const surplus = solar - load
    charge = Math.min(surplus, 10.0); b_charge = 1
    curtail = Math.max(0, surplus - charge)
    grid = 0
  } else if (t >= 17 && t <= 20) {
    // Pointe: discharge battery
    discharge = Math.min(netLoad, 10.0); b_discharge = 1
    grid = Math.max(0, netLoad - discharge)
  } else {
    grid = Math.max(0, netLoad)
  }

  // Simple SOC tracking
  const soc = t < 6 ? 0.5 + (t + 1) * 0.05
            : t < 14 ? 0.9 - (t - 5) * 0.02
            : t < 18 ? 0.72 - (t - 14) * 0.03
            : t < 21 ? 0.6 - (t - 18) * 0.08
            : 0.4 + (t - 21) * 0.03

const tariff: TariffPeriod =
  price === PRICE_NUIT
    ? 'nuit'
    : price === PRICE_POINTE
    ? 'pointe'
    : 'pleines'

  return {
    hour: t, load, solar, grid: parseFloat(grid.toFixed(2)),
    charge: parseFloat(charge.toFixed(2)),
    discharge: parseFloat(discharge.toFixed(2)),
    curtail: parseFloat(curtail.toFixed(2)),
    soc: parseFloat(Math.min(0.9, Math.max(0.1, soc)).toFixed(3)),
    price, hourly_cost: parseFloat((price * grid * 1).toFixed(2)),
    tariff, b_charge, b_discharge,
  }
})

const totalGrid = mockSchedule.reduce((s, r) => s + r.grid, 0)
const naiveCost = mockLoad.reduce((s, l, t) => s + hourlyPrices[t] * l, 0)
const solarCost = mockLoad.reduce((s, l, t) =>
  s + hourlyPrices[t] * Math.max(0, l - mockSolar[t]), 0)
const optCost   = mockSchedule.reduce((s, r) => s + r.hourly_cost, 0)

export const mockOptimization: OptimizationResponse = {
  date: '2025-01-14',
  status: 'optimal',
  cost: {
    naive:                parseFloat(naiveCost.toFixed(2)),
    solar_only:           parseFloat(solarCost.toFixed(2)),
    optimized:            parseFloat(optCost.toFixed(2)),
    savings_vs_naive_pct: parseFloat(((naiveCost - optCost) / naiveCost * 100).toFixed(1)),
    savings_vs_solar_pct: parseFloat(((solarCost - optCost) / solarCost * 100).toFixed(1)),
  },
  schedule: mockSchedule,
  kpis: {
    self_consumption_pct: 87.3,
    self_sufficiency_pct: 62.4,
    peak_grid_kw:         parseFloat(Math.max(...mockSchedule.map(r => r.grid)).toFixed(2)),
    total_grid_kwh:       parseFloat(totalGrid.toFixed(2)),
    total_solar_kwh:      parseFloat(mockSolar.reduce((a, b) => a + b, 0).toFixed(2)),
    total_load_kwh:       parseFloat(mockLoad.reduce((a, b) => a + b, 0).toFixed(2)),
    total_charge_kwh:     parseFloat(mockSchedule.reduce((s, r) => s + r.charge, 0).toFixed(2)),
    total_discharge_kwh:  parseFloat(mockSchedule.reduce((s, r) => s + r.discharge, 0).toFixed(2)),
    total_curtail_kwh:    parseFloat(mockSchedule.reduce((s, r) => s + r.curtail, 0).toFixed(2)),
  },
}

export const mockForecast: ForecastResponse = {
  date: '2025-01-14',
  load_forecast:  mockLoad,
  solar_forecast: mockSolar,
  load_actual:    mockLoad.map(v => +(v * (0.95 + Math.random() * 0.1)).toFixed(2)),
  solar_actual:   mockSolar.map(v => +(v * (0.93 + Math.random() * 0.14)).toFixed(2)),
  accuracy: { r2: 0.9877, mae: 0.54, mase: 0.32 },
}

export const mockDashboard: DashboardResponse = {
  date: '2025-01-14',
  current_hour: 10,
  building_status: 'occupied',
  today_forecast_total: parseFloat(mockLoad.reduce((a, b) => a + b, 0).toFixed(1)),
  current_hour_consumption: mockLoad[10],
  outdoor_temp: 7,
  last_sensor_at: '10:00:00',
  alerts: [
    { type: 'warning', message: 'Peak expected at 13h — 29.8 kW. Battery will discharge.' },
    { type: 'info',    message: 'Pointe period starts at 17h. Battery charged to 90%.' },
    { type: 'success', message: 'Solar generation optimal today — 19.7 kWh expected.' },
  ],
  forecast: mockForecast,
  optimization: mockOptimization,
}

export const mockHistory: HistoryResponse = {
  days: Array.from({ length: 14 }, (_, i) => {
    const occupied = ![5, 6, 12, 13].includes(i)
    const base = occupied ? 18 + Math.random() * 4 : 0
    return {
      date: `2025-01-${(i + 1).toString().padStart(2, '0')}`,
      load_actual:    mockLoad.map(v => +(v * (0.9 + Math.random() * 0.2)).toFixed(2)),
      load_predicted: mockLoad,
      total_actual_kwh:    parseFloat((base + Math.random()).toFixed(2)),
      total_predicted_kwh: parseFloat((base + 0.3).toFixed(2)),
      mae:      parseFloat((0.3 + Math.random() * 0.6).toFixed(2)),
      r2:       parseFloat((0.92 + Math.random() * 0.07).toFixed(4)),
      occupied,
    }
  }),
  summary: { avg_r2: 0.9877, avg_mae: 0.54, total_kwh: 87.4, occupied_days: 10 },
}