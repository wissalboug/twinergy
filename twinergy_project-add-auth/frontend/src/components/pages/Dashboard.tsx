// src/pages/Dashboard.tsx

import { useEffect, useState } from 'react'
import { Line } from 'react-chartjs-2'
import AlertPanel from '../cards/AlertPanel'
import KPICard from '../cards/KPICard'
import ChartCard from '../cards/ChartCard'
import { fetchDashboard } from '../../api/client'
import { getScenario } from '../../services/api'
import type { DashboardResponse, ScenarioResult } from '../../types'
import LoadingScreen from '../../components/layout/LoadingScreen'
import ErrorScreen from '../../components/layout/ErrorScreen'
import { useSettings } from '../../context/SettingsContext'
import { useDemo } from '../../context/DemoContext'

const hourLabels = Array.from({ length: 24 }, (_, i) =>
  `${i.toString().padStart(2, '0')}h`
)

const SCENARIO_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const SC_ROW = {
  display: 'grid' as const,
  gridTemplateColumns: '1fr 1fr',
  gap: '10px',
}

const SC_LABEL = {
  display: 'flex' as const,
  flexDirection: 'column' as const,
  gap: '4px',
}

const SC_INPUT = {
  background: '#0B1020',
  border: '0.5px solid #2a3a64',
  borderRadius: '6px',
  padding: '5px 8px',
  fontSize: '12px',
  color: '#c8d8f0',
  outline: 'none',
  width: '100%',
}

export default function Dashboard() {
  const { settings }                    = useSettings()
  const { demoEnabled }                 = useDemo()
  const [data, setData]                 = useState<DashboardResponse | null>(null)
  const [loading, setLoading]           = useState(true)
  const [error, setError]               = useState<string | null>(null)
  const [lastUpdated, setLastUpdated]   = useState<string | null>(null)

  // Scenario panel state
  const [scenarioOpen, setScenarioOpen] = useState(false)
  const [scMonth, setScMonth]           = useState(1)
  const [scHour, setScHour]             = useState(10)
  const [scTemp, setScTemp]             = useState(15)
  const [scOccupied, setScOccupied]     = useState(true)
  const [scHoliday, setScHoliday]       = useState(false)
  const [scRunning, setScRunning]       = useState(false)
  const [scResult, setScResult]         = useState<ScenarioResult | null>(null)
  const [scError, setScError]           = useState<string | null>(null)

  // Initial fetch + refetch when demo mode changes
  useEffect(() => {
    setLoading(true)
    fetchDashboard()
      .then(d => {
        setData(d)
        setLastUpdated(new Date().toLocaleTimeString('en-GB', { hour12: false }))
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [demoEnabled])

  // Auto-refresh polling — only restarts when refresh interval changes
  // (demoEnabled excluded: the fetch-on-change effect above handles demo switches;
  //  including it here would reset the countdown on every toggle and block ticks)
  useEffect(() => {
    console.log('[Dashboard] Setting up interval with:', settings.refreshInterval, 'seconds')
    const id = setInterval(() => {
      console.log('[Dashboard] Polling tick:', new Date().toLocaleTimeString())
      fetchDashboard()
        .then(d => {
          setData(d)
          setLastUpdated(new Date().toLocaleTimeString('en-GB', { hour12: false }))
        })
        .catch((e: unknown) => {
          console.error('[Dashboard] Poll error:', e instanceof Error ? e.message : e)
        })
    }, settings.refreshInterval * 1000)
    return () => clearInterval(id)
  }, [settings.refreshInterval])

  function runScenario() {
    setScRunning(true)
    setScError(null)
    getScenario({ month: scMonth, hour: scHour, temperature: scTemp, occupied: scOccupied, is_holiday: scHoliday })
      .then(r => setScResult(r))
      .catch((e: unknown) => setScError(e instanceof Error ? e.message : 'Prediction failed'))
      .finally(() => setScRunning(false))
  }

  if (loading) return <LoadingScreen />
  if (error) return <ErrorScreen message={error} />
  if (!data) return null

  const fore  = data.forecast

  const hourlyChartData = {
    labels: hourLabels,
    datasets: [
      {
        label: 'Load forecast',
        data: fore.load_forecast,
        borderColor: '#0066FF',
        backgroundColor: '#0066FF12',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 2,
        pointHoverRadius: 5,
      },
      {
        label: 'Solar generation',
        data: fore.solar_forecast,
        borderColor: '#F39C12',
        backgroundColor: '#F39C1215',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointRadius: 2,
        pointHoverRadius: 5,
      },
      {
        label: 'Grid import',
        data: fore.load_forecast.map((load, h) =>
          Math.max(0, load - (fore.solar_forecast[h] ?? 0))),
        borderColor: '#E74C3C',
        backgroundColor: 'transparent',
        borderDash: [4, 3],
        borderWidth: 2,
        fill: false,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 5,
      },
    ],
  }

  const hourlyChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    scales: {
      x: { grid: { color: '#1a2444' }, ticks: { maxTicksLimit: 12 } },
      y: {
        grid: { color: '#1a2444' },
        ticks: { callback: (v: any) => `${v} kWh` },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) =>
            ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(2)} kWh`,
        },
      },
    },
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

      {/* ── Status bar ───────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', alignItems: 'center' }}>
        {data.last_sensor_at && (
          <span style={{ fontSize: '10px', color: '#38B000aa' }}>
            <i className="ti ti-antenna" style={{ marginRight: '4px', fontSize: '11px' }} aria-hidden="true" />
            Last sensor reading: {data.last_sensor_at}
          </span>
        )}
        <span style={{ fontSize: '10px', color: '#4a6a9a' }}>
          Last updated: {lastUpdated ?? '--:--:--'}
          {' · '}Auto-refresh: {settings.refreshInterval}s
        </span>
      </div>

      {/* ── KPI cards ────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
        <KPICard
          label="Today's forecast total"
          value={data.today_forecast_total.toFixed(1)}
          unit="kWh"
          badge={data.building_status === 'occupied' ? 'Occupied' : 'Closed'}
          badgeColor={data.building_status === 'occupied' ? 'green' : 'muted'}
          icon="ti-bolt"
        />
        <KPICard
          label="Current hour consumption"
          value={data.current_hour_consumption.toFixed(1)}
          unit="kWh"
          badge={`Hour ${data.current_hour}h`}
          badgeColor="blue"
          icon="ti-clock"
        />
        <KPICard
          label="Outdoor temperature"
          value={data.outdoor_temp}
          unit="°C"
          badge="Live"
          badgeColor="blue"
          icon="ti-temperature"
        />
        <KPICard
          label="Optimized daily cost"
          value={data.optimization.cost.optimized.toFixed(0)}
          unit="DA"
          badge={`${data.optimization.cost.savings_vs_naive_pct}% saved`}
          badgeColor="green"
          icon="ti-currency-dram"
        />
      </div>

      {/* ── Hourly energy chart ──────────────────────────────── */}
      <ChartCard
        title="Hourly energy profile — today"
        legend={[
          { color: '#0066FF', label: 'Load forecast' },
          { color: '#F39C12', label: 'Solar generation' },
          { color: '#E74C3C', label: 'Grid import', dashed: true },
        ]}
      >
        <div style={{ height: '200px' }}>
          <Line data={hourlyChartData} options={hourlyChartOptions as any} />
        </div>
      </ChartCard>

      {/* ── Alerts ──────────────────────────────────────────── */}
      {settings.showAlerts && <AlertPanel alerts={data.alerts} />}

      {/* ── Scenario testing panel ───────────────────────────── */}
      <div style={{
        background: '#0D1428',
        border: '0.5px solid #1a2444',
        borderRadius: '10px',
        overflow: 'hidden',
      }}>
        {/* Collapsible header */}
        <div
          onClick={() => setScenarioOpen(o => !o)}
          style={{
            padding: '12px 14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
            userSelect: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 500, color: '#c8d8f0' }}>
            <i className="ti ti-flask" style={{ fontSize: '14px', color: '#4d9fff' }} aria-hidden="true" />
            Test a Scenario
          </div>
          <i
            className={`ti ${scenarioOpen ? 'ti-chevron-up' : 'ti-chevron-down'}`}
            style={{ fontSize: '13px', color: '#4a6a9a' }}
            aria-hidden="true"
          />
        </div>

        {/* Collapsible body */}
        {scenarioOpen && (
          <div style={{
            padding: '0 14px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            borderTop: '0.5px solid #1a2444',
          }}>

            {/* Row 1: Month + Hour */}
            <div style={{ ...SC_ROW, paddingTop: '10px' }}>
              <label style={SC_LABEL}>
                <span style={{ fontSize: '10px', color: '#4a6a9a' }}>Month</span>
                <select
                  value={scMonth}
                  onChange={e => setScMonth(Number(e.target.value))}
                  style={SC_INPUT}
                >
                  {SCENARIO_MONTHS.map((name, i) => (
                    <option key={i + 1} value={i + 1}>{name}</option>
                  ))}
                </select>
              </label>
              <label style={SC_LABEL}>
                <span style={{ fontSize: '10px', color: '#4a6a9a' }}>Hour</span>
                <select
                  value={scHour}
                  onChange={e => setScHour(Number(e.target.value))}
                  style={SC_INPUT}
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>{i.toString().padStart(2, '0')}h</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Row 2: Temperature + Occupancy */}
            <div style={SC_ROW}>
              <label style={SC_LABEL}>
                <span style={{ fontSize: '10px', color: '#4a6a9a' }}>Temperature (°C)</span>
                <input
                  type="number"
                  value={scTemp}
                  onChange={e => setScTemp(Number(e.target.value))}
                  style={SC_INPUT}
                />
              </label>
              <label style={SC_LABEL}>
                <span style={{ fontSize: '10px', color: '#4a6a9a' }}>Occupancy</span>
                <select
                  value={scOccupied ? 'occupied' : 'closed'}
                  onChange={e => setScOccupied(e.target.value === 'occupied')}
                  style={SC_INPUT}
                >
                  <option value="occupied">Occupied</option>
                  <option value="closed">Closed</option>
                </select>
              </label>
            </div>

            {/* Row 3: Holiday toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '11px', color: '#4a6a9a', flex: 1 }}>
                Holiday / no classes
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {(['No', 'Yes'] as const).map(val => {
                  const active = (val === 'Yes') === scHoliday
                  return (
                    <button
                      key={val}
                      onClick={() => setScHoliday(val === 'Yes')}
                      style={{
                        background: active ? '#0066FF22' : '#1a2444',
                        border: `0.5px solid ${active ? '#0066FF44' : '#2a3a64'}`,
                        borderRadius: '6px',
                        padding: '4px 16px',
                        fontSize: '11px',
                        color: active ? '#4d9fff' : '#4a6a9a',
                        cursor: 'pointer',
                      }}
                    >
                      {val}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Row 4: Run Prediction button */}
            <button
              onClick={runScenario}
              disabled={scRunning}
              style={{
                background: '#0066FF22',
                border: '0.5px solid #0066FF66',
                borderRadius: '8px',
                padding: '10px',
                fontSize: '12px',
                fontWeight: 500,
                color: '#4d9fff',
                cursor: scRunning ? 'wait' : 'pointer',
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                opacity: scRunning ? 0.7 : 1,
              }}
            >
              <i
                className={`ti ${scRunning ? 'ti-loader-2' : 'ti-player-play'}`}
                style={{ fontSize: '14px' }}
                aria-hidden="true"
              />
              {scRunning ? 'Running prediction...' : 'Run Prediction'}
            </button>

            {/* Error display */}
            {scError && (
              <div style={{
                padding: '10px',
                background: '#E74C3C11',
                border: '0.5px solid #E74C3C44',
                borderRadius: '6px',
                fontSize: '11px',
                color: '#E74C3C',
              }}>
                {scError}
              </div>
            )}

            {/* Result card */}
            {scResult && (
              <div style={{
                background: '#0B1020',
                border: '0.5px solid #1a2444',
                borderRadius: '8px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}>
                {/* Metric row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                  {[
                    { label: 'Energy consumption', value: `${scResult.energy_kwh.toFixed(2)} kWh`, color: '#4d9fff' },
                    { label: 'Solar production',   value: `${scResult.solar_kwh.toFixed(2)} kWh`,  color: '#F39C12' },
                    { label: 'Net from grid',       value: `${scResult.net_kwh.toFixed(2)} kWh`,   color: '#E74C3C' },
                  ].map(item => (
                    <div key={item.label} style={{
                      padding: '8px',
                      background: '#0D1428',
                      borderRadius: '6px',
                      textAlign: 'center',
                    }}>
                      <div style={{ fontSize: '15px', fontWeight: 500, color: item.color }}>
                        {item.value}
                      </div>
                      <div style={{ fontSize: '9px', color: '#4a6a9a', marginTop: '2px' }}>
                        {item.label}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Interpretation */}
                <div style={{
                  padding: '8px 10px',
                  background: '#38B00010',
                  border: '0.5px solid #38B00030',
                  borderRadius: '6px',
                  fontSize: '11px',
                  color: '#7a9ac0',
                  fontStyle: 'italic',
                  lineHeight: 1.5,
                }}>
                  {scResult.interpretation}
                </div>

                {/* Conditions used chips */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {Object.entries(scResult.conditions_used).map(([k, v]) => (
                    <span key={k} style={{
                      padding: '2px 8px',
                      background: '#1a2444',
                      borderRadius: '4px',
                      fontSize: '10px',
                      color: '#7a9ac0',
                    }}>
                      {v}
                    </span>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}
      </div>

    </div>
  )
}
