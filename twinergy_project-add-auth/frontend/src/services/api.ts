import type {
  DashboardResponse,
  ForecastResponse,
  HistoryResponse,
  OptimizationResponse,
  Alert,
  ScenarioRequest,
  ScenarioResult,
} from '../types'

const BASE_URL  = 'http://localhost:8000'
const TOKEN_KEY = 'twinergy_token'

// ── Auth helpers ──────────────────────────────────────────────────────────────
function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY)
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function handleUnauthorized(): void {
  localStorage.removeItem(TOKEN_KEY)
  // Notify AuthContext (set in AuthContext.tsx useEffect) so React state
  // clears and the Login page renders without a full page reload.
  const logoutFn = (window as any).__twinergyLogout
  if (typeof logoutFn === 'function') {
    logoutFn()
  } else {
    window.location.reload()   // fallback: hard reload
  }
}

// ── Generic GET wrapper ───────────────────────────────────────────────────────
async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: getAuthHeaders(),
  })
  if (res.status === 401) {
    handleUnauthorized()
    throw new Error('Session expired — please log in again')
  }
  if (!res.ok) throw new Error(`API error ${res.status}: ${path}`)
  return res.json() as Promise<T>
}

// ── API functions ─────────────────────────────────────────────────────────────
export async function getDashboard(): Promise<DashboardResponse> {
  return request<DashboardResponse>('/api/dashboard')
}

export async function getEnergyForecast(date?: string): Promise<ForecastResponse> {
  const query = date ? `?date=${encodeURIComponent(date)}` : ''
  return request<ForecastResponse>(`/api/forecast/energy${query}`)
}

export async function getSolarForecast(): Promise<ForecastResponse> {
  return request<ForecastResponse>('/api/forecast/solar').then(data => ({
    date: data.date,
    load_forecast: [],
    solar_forecast: (data as any).solar_forecast ?? [],
    load_actual: null,
    solar_actual: null,
    accuracy: { r2: 0, mae: 0, mase: 0 },
  }))
}

export async function getNetForecast(): Promise<number[]> {
  const data = await request<{ net_load: number[] }>('/api/forecast/net')
  return data.net_load
}

export async function getHistory(days: number = 14): Promise<HistoryResponse> {
  return request<HistoryResponse>(`/api/history?days=${days}`)
}

export async function getOptimization(): Promise<OptimizationResponse> {
  return request<OptimizationResponse>('/api/optimization')
}

export async function getAlerts(): Promise<Alert[]> {
  return request<Alert[]>('/api/alerts')
}

export async function resolveAlert(id: number): Promise<void> {
  const res = await fetch(`${BASE_URL}/api/alerts/${id}/resolve`, {
    method:  'POST',
    headers: getAuthHeaders(),
  })
  if (res.status === 401) { handleUnauthorized(); return }
  if (!res.ok) throw new Error(`Failed to resolve alert ${id}`)
}

export async function getScenario(req: ScenarioRequest): Promise<ScenarioResult> {
  const res = await fetch(`${BASE_URL}/api/scenario/run`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body:    JSON.stringify(req),
  })
  if (res.status === 401) { handleUnauthorized(); throw new Error('Session expired') }
  if (!res.ok) throw new Error(`API error ${res.status}: /api/scenario/run`)
  return res.json() as Promise<ScenarioResult>
}

// ── Demo mode ─────────────────────────────────────────────────────────────────
export interface DemoStatus {
  enabled: boolean
  date:    string | null
}

export interface DemoSetResponse {
  status:    string
  demo_mode: boolean
  date:      string | null
}

export async function getDemoStatus(): Promise<DemoStatus> {
  return request<DemoStatus>('/api/demo/status')
}

export async function setDemoMode(enabled: boolean, date?: string): Promise<DemoSetResponse> {
  const res = await fetch(`${BASE_URL}/api/demo/set`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body:    JSON.stringify({ enabled, date: date ?? null }),
  })
  if (res.status === 401) { handleUnauthorized(); throw new Error('Session expired') }
  if (!res.ok) throw new Error(`API error ${res.status}: /api/demo/set`)
  return res.json() as Promise<DemoSetResponse>
}
