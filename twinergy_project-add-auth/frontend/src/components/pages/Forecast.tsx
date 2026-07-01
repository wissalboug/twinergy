// src/pages/Forecast.tsx
import { useState, useEffect } from 'react'
import { Line }       from 'react-chartjs-2'
import DayCard        from '../cards/DayCard'
import KPICard        from '../cards/KPICard'
import ChartCard      from '../cards/ChartCard'
import { getEnergyForecast, getOptimization } from '../../services/api'
import type { ForecastResponse, OptimizationResponse } from '../../types'
import { useDemo } from '../../context/DemoContext'

// ── Day entry type ────────────────────────────────────────────
interface DayEntry {
  day: string      // 'MON'
  date: string     // 'Jan 14' (display)
  isoDate: string  // '2025-01-14' (for API)
  energy: number   // kWh
  tMin: number
  tMax: number
  occupied: boolean
}

// ── Local-date ISO string (avoids UTC day-shift for timezones east of UTC) ──
function localIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ── Generate N days forward from a start date ────────────────
// Algeria weekend: Friday (5) + Saturday (6)
// Summer break:   June (5) + July (6) + August (7) — 0-based month
function buildDaysFromToday(n: number, start?: Date): DayEntry[] {
  const today   = start ?? new Date()
  const entries: DayEntry[] = []
  for (let i = 0; i < n; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() + i)
    const month = d.getMonth()   // 0-based
    const dow   = d.getDay()     // 0=Sun … 6=Sat
    const [tMin, tMax] = SEASONAL_TEMPS[month]
    const isWeekend     = dow === 5 || dow === 6
    const isSummerBreak = month === 5 || month === 6 || month === 7
    const occupied      = !isWeekend && !isSummerBreak
    entries.push({
      day:      DAY_NAMES[dow],
      date:     `${MONTH_NAMES[month]} ${d.getDate()}`,
      isoDate:  localIso(d),
      energy:   occupied ? 18.0 : 0,
      tMin,
      tMax,
      occupied,
    })
  }
  return entries
}

// Days fetched for each horizon
const HORIZON_DAYS: Record<Horizon, number> = { '7d': 7, '14d': 14, '1m': 30 }

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
const DAY_NAMES   = ['SUN','MON','TUE','WED','THU','FRI','SAT']

// Season-based temperature estimate for Constantine, Algeria (by month index 0–11)
const SEASONAL_TEMPS: [number, number][] = [
  [2, 8], [3, 9], [7, 14], [11, 18], [15, 23], [20, 30],
  [24, 35], [23, 34], [17, 25], [12, 20], [7, 14], [3, 9],
]


const TODAY_ISO = localIso(new Date())

const hourLabels = Array.from({ length: 24 }, (_, i) =>
  `${i.toString().padStart(2, '0')}h`
)

type Horizon = '7d' | '14d' | '1m'

export default function Forecast() {
  const { demoEnabled, demoDate } = useDemo()
  const [horizon, setHorizon]             = useState<Horizon>('7d')
  const [activeDays, setActiveDays]       = useState<DayEntry[]>(() => buildDaysFromToday(7))
  const [selectedDay, setSelectedDay]     = useState(0)
  const [activeIsoDate, setActiveIsoDate] = useState(TODAY_ISO)
  const [fore, setFore]                   = useState<ForecastResponse | null>(null)
  const [optResult, setOptResult]         = useState<OptimizationResponse | null>(null)
  const [loading, setLoading]             = useState(true)
  const [chartLoading, setChartLoading]   = useState(false)
  const [error, setError]                 = useState<string | null>(null)

  // Re-fetch hourly chart and optimization whenever the selected date changes
  useEffect(() => {
    console.log('[Forecast] fetching for activeIsoDate:', activeIsoDate)
    setChartLoading(true)
    Promise.all([getEnergyForecast(activeIsoDate), getOptimization()])
      .then(([foreData, optData]) => {
        console.log('[Forecast] load_forecast for', activeIsoDate, ':', foreData.load_forecast)
        console.log('[Forecast] load_actual:', foreData.load_actual)
        setFore(foreData)
        setOptResult(optData)
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        setLoading(false)
        setChartLoading(false)
      })
  }, [activeIsoDate])

  // When demo mode toggles, rebuild day cards and reset to demo/real date
  useEffect(() => {
    // Use demoDate string directly to avoid UTC day-shift from toISOString()
    const isoDate = demoEnabled && demoDate ? demoDate : TODAY_ISO
    const start   = new Date(isoDate + 'T00:00:00')
    setActiveDays(buildDaysFromToday(HORIZON_DAYS[horizon], start))
    setSelectedDay(0)
    setActiveIsoDate(isoDate)
  }, [demoEnabled, demoDate]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleHorizonChange(h: Horizon) {
    if (h === horizon) return
    setHorizon(h)
    const isoDate = demoEnabled && demoDate ? demoDate : TODAY_ISO
    const start   = new Date(isoDate + 'T00:00:00')
    const days    = buildDaysFromToday(HORIZON_DAYS[h], start)
    setActiveDays(days)
    setSelectedDay(0)
    setActiveIsoDate(isoDate)
  }

  if (loading) return <div style={{ padding: '20px', color: '#c8d8f0' }}>Loading...</div>
  if (error)   return <div style={{ padding: '20px', color: '#E74C3C' }}>Error: {error}</div>
  if (!fore)   return null

  // ── Load forecast chart ────────────────────────────────────
  const loadChartData = {
    labels: hourLabels,
    datasets: [
      {
        label: 'Predicted load',
        data: fore.load_forecast.map(v => Math.max(0, v)),
        borderColor: '#0066FF',
        backgroundColor: '#0066FF12',
        borderWidth: 2.5,
        fill: true,
        tension: 0.4,
        pointRadius: 2,
        pointHoverRadius: 6,
      },
      {
        label: 'Actual (simulation)',
        data: fore.load_actual ?? [],
        borderColor: '#00FF88',
        backgroundColor: 'transparent',
        borderDash: [8, 4],
        borderWidth: 3,
        fill: false,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 6,
        spanGaps: false,
      },
    ],
  }

  const loadChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    scales: {
      x: {
        grid: { color: '#1a2444' },
        ticks: { maxTicksLimit: 12 },
      },
      y: {
        grid: { color: '#1a2444' },
        ticks: { callback: (v: any) => `${v} kWh` },
        min: 0,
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

  // ── Solar forecast chart ───────────────────────────────────
  const solarChartData = {
    labels: hourLabels,
    datasets: [
      {
        label: 'Predicted solar',
        data: fore.solar_forecast,
        borderColor: '#F39C12',
        backgroundColor: '#F39C1220',
        borderWidth: 2.5,
        fill: true,
        tension: 0.4,
        pointRadius: 2,
        pointHoverRadius: 6,
      },
      {
        label: 'Actual (simulation)',
        data: fore.solar_actual,
        borderColor: '#E74C3C',
        backgroundColor: 'transparent',
        borderDash: [5, 3],
        borderWidth: 2,
        fill: false,
        tension: 0.4,
        pointRadius: 2,
        pointHoverRadius: 6,
      },
    ],
  }

  const solarChartOptions = {
    ...loadChartOptions,
    scales: {
      ...loadChartOptions.scales,
      y: {
        grid: { color: '#1a2444' },
        ticks: { callback: (v: any) => `${v} kWh` },
        min: 0,
      },
    },
  }

  // ── Period summary stats ───────────────────────────────────
  const occupiedDays = activeDays.filter(d => d.occupied)
  const totalWeekKwh = occupiedDays.reduce((s, d) => s + d.energy, 0)
  const peakDay      = occupiedDays.length > 0
    ? occupiedDays.reduce((a, b) => a.energy > b.energy ? a : b)
    : null
  const avgDayKwh    = occupiedDays.length > 0 ? totalWeekKwh / occupiedDays.length : 0

  const summaryTitle = horizon === '7d' ? 'Week summary'
                     : horizon === '14d' ? '2-week summary'
                     : 'Month summary'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

      {/* ── Top bar ─────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <span style={{
          fontSize: '15px', fontWeight: 500, color: '#c8d8f0',
        }}>
          Forecast
        </span>

        {/* Horizon selector */}
        <div style={{ display: 'flex', gap: '6px' }}>
          {(['7d', '14d', '1m'] as Horizon[]).map(h => (
            <button
              key={h}
              onClick={() => handleHorizonChange(h)}
              style={{
                background: horizon === h
                  ? '#0066FF22' : '#1a2444',
                border: `0.5px solid ${horizon === h
                  ? '#0066FF44' : '#2a3a64'}`,
                borderRadius: '6px',
                padding: '5px 14px',
                fontSize: '11px',
                color: horizon === h ? '#4d9fff' : '#4a6a9a',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {h}
            </button>
          ))}
        </div>
      </div>

      {/* ── Day cards (scrollable for 14d/1m) ───────────── */}
      <div style={{
        display: 'flex',
        gap: '8px',
        overflowX: 'auto',
        paddingBottom: '4px',
      }}>
        {activeDays.map((d, i) => (
          <div
            key={d.isoDate}
            onClick={() => {
              if (!d.occupied) return
              setSelectedDay(i)
              setActiveIsoDate(d.isoDate)
            }}
            style={{
              cursor: d.occupied ? 'pointer' : 'default',
              outline: selectedDay === i
                ? '1.5px solid #0066FF66' : 'none',
              borderRadius: '8px',
              flexShrink: 0,
            }}
          >
            <DayCard
              dayName={d.day}
              date={d.date}
              energy={d.energy}
              tempMin={d.tMin}
              tempMax={d.tMax}
              occupied={d.occupied}
              isToday={d.isoDate === TODAY_ISO}
            />
          </div>
        ))}
      </div>

      {/* ── Practical metric cards ───────────────────────── */}
      {(() => {
        // Use non-negative values throughout to match the clamped chart display
        const clipped  = fore.load_forecast.map(v => Math.max(0, v))
        const totalKwh = clipped.reduce((a, b) => a + b, 0)
        const peakIdx  = clipped.indexOf(Math.max(...clipped))
        const peakKwh  = clipped[peakIdx]
        const costDA = optResult?.cost.optimized ?? 0
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
            <KPICard
              label="Daily forecast total"
              value={totalKwh.toFixed(2)}
              unit="kWh"
              badge="24h forecast"
              badgeColor="blue"
              icon="ti-bolt"
            />
            <KPICard
              label="Peak hour"
              value={`${peakIdx.toString().padStart(2, '0')}:00 — ${peakKwh.toFixed(2)} kWh`}
              badge="Highest demand"
              badgeColor="orange"
              icon="ti-trending-up"
            />
            <KPICard
              label="Optimized daily cost"
              value={costDA.toFixed(2)}
              unit="DA"
              badge={`${optResult?.cost.savings_vs_naive_pct ?? 0}% saved`}
              badgeColor="muted"
              icon="ti-currency-dram"
            />
          </div>
        )
      })()}

      {/* ── Load forecast chart ──────────────────────────── */}
      <ChartCard
        title={`Hourly load forecast — ${activeDays[selectedDay]?.date ?? 'selected day'}`}
        legend={[
          { color: '#0066FF', label: 'LSTM predicted' },
          { color: '#38B000', label: 'Actual (simulation)', dashed: true },
        ]}
      >
        {chartLoading && (
          <div style={{ fontSize: '11px', color: '#4a6a9a', marginBottom: '6px' }}>
            Loading forecast...
          </div>
        )}

        {/* Occupied hours annotation */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '8px',
          fontSize: '10px',
          color: '#4a6a9a',
        }}>
          <div style={{
            width: '12px', height: '12px',
            borderRadius: '2px',
            background: '#38B00010',
            border: '0.5px solid #38B00040',
          }} />
          Occupied hours (08h30 – 16h00)
        </div>

        <div style={{ height: '180px' }}>
          <Line
            data={loadChartData}
            options={loadChartOptions as any}
            plugins={[{
              id: 'occupiedBg',
              beforeDraw(chart: any) {
                const { ctx, chartArea, scales } = chart
                if (!chartArea) return
                ctx.save()
                ctx.fillStyle = '#38B00010'
                const x1 = scales.x.getPixelForValue(8)
                const x2 = scales.x.getPixelForValue(16)
                ctx.fillRect(
                  x1, chartArea.top,
                  x2 - x1, chartArea.bottom - chartArea.top
                )
                ctx.restore()
              },
            }]}
          />
        </div>
      </ChartCard>

      {/* ── Solar + period summary ───────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '3fr 2fr',
        gap: '12px',
      }}>
        {/* Solar forecast chart */}
        <ChartCard
          title="Solar PV generation forecast — 20 kWp system"
          legend={[
            { color: '#F39C12', label: 'Predicted solar' },
            { color: '#E74C3C', label: 'Actual (simulation)', dashed: true },
          ]}
        >
          <div style={{ height: '160px' }}>
            <Line
              data={solarChartData}
              options={solarChartOptions as any}
            />
          </div>

          {/* Solar stats strip */}
          <div style={{
            display: 'flex',
            gap: '8px',
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: '0.5px solid #1a2444',
          }}>
            {[
              {
                label: 'Peak generation',
                value: `${Math.max(...fore.solar_forecast).toFixed(1)} kW`,
                color: '#F39C12',
              },
              {
                label: 'Total today',
                value: `${fore.solar_forecast.reduce((a,b) => a+b,0).toFixed(1)} kWh`,
                color: '#F39C12',
              },
              {
                label: 'Daylight hours',
                value: `${fore.solar_forecast.filter(v => v > 0.1).length}h`,
                color: '#4a6a9a',
              },
              {
                label: 'Solar noon',
                value: `${fore.solar_forecast.indexOf(
                  Math.max(...fore.solar_forecast)
                ).toString().padStart(2,'0')}h00`,
                color: '#4a6a9a',
              },
            ].map(item => (
              <div key={item.label} style={{
                flex: 1,
                padding: '6px 8px',
                background: '#0B1020',
                borderRadius: '5px',
                textAlign: 'center',
              }}>
                <div style={{
                  fontSize: '13px',
                  fontWeight: 500,
                  color: item.color,
                }}>
                  {item.value}
                </div>
                <div style={{
                  fontSize: '10px',
                  color: '#4a6a9a',
                  marginTop: '2px',
                }}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </ChartCard>

        {/* Period summary panel */}
        <div style={{
          background: '#0D1428',
          border: '0.5px solid #1a2444',
          borderRadius: '10px',
          padding: '14px',
        }}>
          <div style={{
            fontSize: '12px',
            fontWeight: 500,
            color: '#c8d8f0',
            marginBottom: '12px',
          }}>
            {summaryTitle}
          </div>

          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
          }}>
            {[
              {
                label: 'Total predicted',
                value: `${totalWeekKwh.toFixed(1)} kWh`,
                color: '#4d9fff',
              },
              {
                label: 'Occupied days',
                value: `${occupiedDays.length} / ${activeDays.length}`,
                color: '#38B000',
              },
              {
                label: 'Peak day',
                value: peakDay
                  ? `${peakDay.day} — ${peakDay.energy.toFixed(1)} kWh`
                  : '—',
                color: '#c8d8f0',
              },
              {
                label: 'Avg per day',
                value: `${avgDayKwh.toFixed(1)} kWh`,
                color: '#c8d8f0',
              },
              {
                label: 'Avg temperature',
                value: '7°C',
                color: '#c8d8f0',
              },
            ].map(item => (
              <div key={item.label} style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 10px',
                background: '#0B1020',
                borderRadius: '6px',
              }}>
                <span style={{
                  fontSize: '11px', color: '#4a6a9a'
                }}>
                  {item.label}
                </span>
                <span style={{
                  fontSize: '12px',
                  fontWeight: 500,
                  color: item.color,
                }}>
                  {item.value}
                </span>
              </div>
            ))}

            {/* Next holiday */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 10px',
              background: '#38B00010',
              borderRadius: '6px',
              border: '0.5px solid #38B00030',
            }}>
              <span style={{ fontSize: '11px', color: '#38B000' }}>
                Next holiday
              </span>
              <span style={{ fontSize: '11px', color: '#38B000' }}>
                Eid al-Fitr — Mar 31
              </span>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}
