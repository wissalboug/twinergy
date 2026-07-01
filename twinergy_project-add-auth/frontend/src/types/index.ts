// src/types/index.ts

// ── Tariff ──────────────────────────────────────────────────
export type TariffPeriod = 'nuit' | 'pleines' | 'pointe'

// ── Forecast ────────────────────────────────────────────────
export interface ForecastResponse {
  date: string
  load_forecast: number[]      // 24 values [kWh]
  solar_forecast: number[]     // 24 values [kWh]
  load_actual: (number | null)[] | null // null elements = no data for that hour
  solar_actual: (number | null)[] | null
  accuracy: {
    r2: number                 // e.g. 0.9877
    mae: number                // e.g. 0.54 kWh/h
    mase: number               // e.g. 0.32
  }
}

// ── Optimization schedule (one row per hour) ─────────────────
export interface HourSchedule {
  hour: number           // 0..23
  load: number           // kW
  solar: number          // kW
  grid: number           // kW
  charge: number         // kW
  discharge: number      // kW
  curtail: number        // kW
  soc: number            // fraction 0..1
  price: number          // DA/kWh
  hourly_cost: number    // DA
  tariff: TariffPeriod
  b_charge: 0 | 1
  b_discharge: 0 | 1
}

// ── Optimization result ──────────────────────────────────────
export interface OptimizationResponse {
  date: string
  status: 'optimal' | 'infeasible'
  cost: {
    naive: number          // DA/day
    solar_only: number     // DA/day
    optimized: number      // DA/day
    savings_vs_naive_pct: number
    savings_vs_solar_pct: number
  }
  schedule: HourSchedule[]  // 24 entries
  kpis: {
    self_consumption_pct: number
    self_sufficiency_pct: number
    peak_grid_kw: number
    total_grid_kwh: number
    total_solar_kwh: number
    total_load_kwh: number
    total_charge_kwh: number
    total_discharge_kwh: number
    total_curtail_kwh: number
  }
}

// ── Dashboard ────────────────────────────────────────────────
export interface Alert {
  type: 'warning' | 'info' | 'success'
  message: string
}

export interface DashboardResponse {
  date: string
  current_hour: number
  building_status: 'occupied' | 'closed'
  today_forecast_total: number
  current_hour_consumption: number
  outdoor_temp: number
  last_sensor_at: string | null
  alerts: Alert[]
  forecast: ForecastResponse
  optimization: OptimizationResponse
}

// ── History ──────────────────────────────────────────────────
export interface HistoryDay {
  date: string
  load_actual: number[]
  load_predicted: number[]
  total_actual_kwh: number
  total_predicted_kwh: number
  mae: number
  r2: number
  occupied: boolean
}

export interface HistoryResponse {
  days: HistoryDay[]
  summary: {
    avg_r2: number
    avg_mae: number
    total_kwh: number
    occupied_days: number
  }
}

// ── Scenario ─────────────────────────────────────────────────
export interface ScenarioRequest {
  month: number
  hour: number
  temperature: number
  occupied: boolean
  is_holiday: boolean
}

export interface ScenarioResult {
  energy_kwh: number
  solar_kwh: number
  net_kwh: number
  interpretation: string
  conditions_used: {
    month: string
    hour: string
    temperature: string
    status: string
  }
}