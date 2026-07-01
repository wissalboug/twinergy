// src/api/client.ts
import { API_BASE, USE_MOCK } from '../config'
import {
  mockDashboard,
  mockForecast,
  mockOptimization,
  mockHistory,
} from '../mock/mockData'
import type {
  DashboardResponse,
  ForecastResponse,
  OptimizationResponse,
  HistoryResponse,
} from '../types'

const TOKEN_KEY = 'twinergy_token'

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem(TOKEN_KEY)
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function handleUnauthorized(): void {
  localStorage.removeItem(TOKEN_KEY)
  const logoutFn = (window as any).__twinergyLogout
  if (typeof logoutFn === 'function') {
    logoutFn()
  } else {
    window.location.reload()
  }
}

// ── Generic fetch wrapper ─────────────────────────────────────────────────────
async function apiFetch<T>(
  endpoint: string,
  options?: RequestInit,
): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    cache:   'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      // Allow callers to override headers (e.g. POST bodies)
      ...(options?.headers as Record<string, string> | undefined),
    },
    ...options,
  })

  if (res.status === 401) {
    handleUnauthorized()
    throw new Error('Session expired — please log in again')
  }

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`API error ${res.status} on ${endpoint}: ${text}`)
  }

  return res.json() as Promise<T>
}

// ── Simulate network delay for mock data ──────────────────────────────────────
function mockDelay<T>(data: T, ms = 400): Promise<T> {
  return new Promise(resolve => setTimeout(() => resolve(data), ms))
}

// ── API functions ─────────────────────────────────────────────────────────────

export async function fetchDashboard(
  date?: string
): Promise<DashboardResponse> {
  if (USE_MOCK) return mockDelay(mockDashboard)
  const params = date ? `?date=${date}` : ''
  return apiFetch<DashboardResponse>(`/api/dashboard${params}`)
}

export async function fetchForecast(
  date: string
): Promise<ForecastResponse> {
  if (USE_MOCK) return mockDelay(mockForecast)
  return apiFetch<ForecastResponse>('/api/forecast', {
    method: 'POST',
    body:   JSON.stringify({ date }),
  })
}

export async function fetchOptimization(
  date: string,
  socInitial: number = 0.5
): Promise<OptimizationResponse> {
  if (USE_MOCK) return mockDelay(mockOptimization, 800)
  return apiFetch<OptimizationResponse>('/api/optimize', {
    method: 'POST',
    body:   JSON.stringify({ date, soc_initial: socInitial }),
  })
}

export async function fetchHistory(
  filter: 'week' | 'month' | 'semester' | 'year' = 'week'
): Promise<HistoryResponse> {
  if (USE_MOCK) return mockDelay(mockHistory)
  return apiFetch<HistoryResponse>(`/api/history?filter=${filter}`)
}

export async function runOptimization(payload: {
  date: string
  soc_initial: number
  battery_capacity_kwh: number
  battery_max_power_kw: number
  pv_capacity_kwp: number
}): Promise<OptimizationResponse> {
  if (USE_MOCK) return mockDelay(mockOptimization, 1200)
  return apiFetch<OptimizationResponse>('/api/optimize/run', {
    method: 'POST',
    body:   JSON.stringify(payload),
  })
}

export async function checkBackendHealth(): Promise<boolean> {
  if (USE_MOCK) return mockDelay(true, 100)
  try {
    // /health is intentionally unprotected — no auth header needed
    await fetch(`${API_BASE}/health`, { cache: 'no-store' })
    return true
  } catch {
    return false
  }
}
