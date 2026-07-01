// src/pages/History.tsx
import { useState, useEffect } from 'react'
import { Bar, Line } from 'react-chartjs-2'
import ChartCard     from '../cards/ChartCard'
import { getHistory } from '../../services/api'
import type { HistoryResponse } from '../../types'

// ── Filter type ──────────────────────────────────────────────
type Filter = 'week' | 'month' | 'semester' | 'year'

const filterToDays: Record<Filter, number> = {
  week:     7,
  month:    30,
  semester: 120,
  year:     365,
}

const filterLabel: Record<Filter, string> = {
  week:     'last 7 days',
  month:    'last 30 days',
  semester: 'last 4 months',
  year:     'last 12 months',
}

// ── Monthly trend data ───────────────────────────────────────
const monthlyData = {
  labels: ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
  predicted: [310, 295, 280, 330, 340, 310, 290],
  actual:    [305, 300, 275, 325, 335, 308, 285],
}

// ── Error distribution (histogram bins) ─────────────────────
// Simulates the residual distribution for occupied hours
const errorBins = {
  labels: ['-2.0', '-1.5', '-1.0', '-0.5', '0', '+0.5', '+1.0', '+1.5', '+2.0'],
  counts: [2, 5, 11, 22, 31, 20, 10, 4, 2],
}

export default function History() {
  const [filter, setFilter]         = useState<Filter>('week')
  const [data, setData]             = useState<HistoryResponse | null>(null)
  const [loading, setLoading]       = useState(true)
  const [chartLoading, setChartLoading] = useState(false)
  const [error, setError]           = useState<string | null>(null)

  useEffect(() => {
    setChartLoading(true)
    getHistory(filterToDays[filter])
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        setLoading(false)
        setChartLoading(false)
      })
  }, [filter])

  if (loading) return <div style={{ padding: '20px', color: '#c8d8f0' }}>Loading...</div>
  if (error)   return <div style={{ padding: '20px', color: '#E74C3C' }}>Error: {error}</div>
  if (!data)   return null

  const days    = data.days
  const summary = data.summary

  // ── 14-day grouped bar chart ─────────────────────────────
  const barChartData = {
    labels: days.map(d => {
      const date = new Date(d.date)
      return `${date.getDate()}/${date.getMonth() + 1}`
    }),
    datasets: [
      {
        label: 'Predicted',
        data: days.map(d =>
          d.occupied ? d.total_predicted_kwh : 0
        ),
        backgroundColor: days.map(d =>
          d.occupied ? '#0066FFaa' : '#1a2444'
        ),
        borderRadius: 3,
        borderSkipped: false,
      },
      {
        label: 'Actual',
        data: days.map(d =>
          d.occupied ? d.total_actual_kwh : 0
        ),
        backgroundColor: days.map(d =>
          d.occupied ? '#38B000aa' : '#1a244488'
        ),
        borderRadius: 3,
        borderSkipped: false,
      },
    ],
  }

  const barChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    scales: {
      x: {
        grid: { display: false },
        ticks: { font: { size: 10 } },
      },
      y: {
        grid: { color: '#1a2444' },
        ticks: {
          callback: (v: any) => `${v} kWh`,
          font: { size: 10 },
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            if (ctx.parsed.y === 0) return ' Closed'
            return ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(2)} kWh`
          },
        },
      },
    },
  }

  // ── Monthly trend chart ───────────────────────────────────
  const monthlyChartData = {
    labels: monthlyData.labels,
    datasets: [
      {
        label: 'Predicted',
        data: monthlyData.predicted,
        borderColor: '#0066FF',
        backgroundColor: '#0066FF18',
        borderWidth: 2.5,
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 7,
        pointBackgroundColor: '#0066FF',
        pointBorderColor: '#0D1428',
        pointBorderWidth: 2,
      },
      {
        label: 'Actual',
        data: monthlyData.actual,
        borderColor: '#38B000',
        backgroundColor: 'transparent',
        borderDash: [5, 3],
        borderWidth: 2,
        fill: false,
        tension: 0.4,
        pointRadius: 4,
        pointHoverRadius: 7,
        pointBackgroundColor: '#38B000',
        pointBorderColor: '#0D1428',
        pointBorderWidth: 2,
      },
    ],
  }

  const monthlyChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    scales: {
      x: { grid: { display: false } },
      y: {
        grid: { color: '#1a2444' },
        ticks: {
          callback: (v: any) => `${v} kWh`,
          font: { size: 10 },
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) =>
            ` ${ctx.dataset.label}: ${ctx.parsed.y} kWh`,
        },
      },
    },
  }

  // ── Error distribution chart ──────────────────────────────
  const errorChartData = {
    labels: errorBins.labels,
    datasets: [{
      label: 'Frequency',
      data: errorBins.counts,
      backgroundColor: errorBins.counts.map((_, i) => {
        // Color center bars green (close to zero error),
        // outer bars orange/red
        const dist = Math.abs(i - 4)
        return dist === 0 ? '#38B000cc'
             : dist === 1 ? '#38B000aa'
             : dist === 2 ? '#F39C12aa'
             : '#E74C3C88'
      }),
      borderRadius: 3,
      borderSkipped: false,
    }],
  }

  const errorChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: {
        grid: { display: false },
        title: {
          display: true,
          text: 'Prediction error (kWh)',
          color: '#4a6a9a',
          font: { size: 10 },
        },
      },
      y: {
        grid: { color: '#1a2444' },
        title: {
          display: true,
          text: 'Frequency',
          color: '#4a6a9a',
          font: { size: 10 },
        },
        ticks: { font: { size: 10 } },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) =>
            ` ${ctx.parsed.y} hours with this error`,
        },
      },
    },
  }

  // ── R² color helper ───────────────────────────────────────
  const r2Color = (r2: number) =>
    r2 >= 0.95 ? '#38B000'
    : r2 >= 0.85 ? '#F39C12'
    : '#E74C3C'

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
          History
        </span>

        {/* Filter buttons */}
        <div style={{ display: 'flex', gap: '6px' }}>
          {(['week', 'month', 'semester', 'year'] as Filter[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                background: filter === f ? '#0066FF22' : '#1a2444',
                border: `0.5px solid ${filter === f
                  ? '#0066FF44' : '#2a3a64'}`,
                borderRadius: '6px',
                padding: '5px 14px',
                fontSize: '11px',
                color: filter === f ? '#4d9fff' : '#4a6a9a',
                cursor: 'pointer',
                textTransform: 'capitalize',
                transition: 'all 0.15s ease',
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* ── Summary KPI cards ────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: '10px',
      }}>
        {[
          {
            label: `Total (${filter})`,
            value: `${summary.total_kwh.toFixed(1)} kWh`,
            sub: `${summary.occupied_days} occupied days`,
            color: '#4d9fff',
            icon: 'ti-bolt',
          },
          {
            label: 'Avg prediction accuracy',
            value: `${(summary.avg_r2 * 100).toFixed(2)}%`,
            sub: `R² = ${summary.avg_r2} occupied hours`,
            color: '#38B000',
            icon: 'ti-target',
          },
          {
            label: 'Avg MAE',
            value: `${summary.avg_mae.toFixed(2)} kWh/h`,
            sub: 'Mean absolute error per hour',
            color: '#c8d8f0',
            icon: 'ti-arrows-horizontal',
          },
          {
            label: 'Occupied days',
            value: `${summary.occupied_days} / ${days.length}`,
            sub: 'Days with students present',
            color: '#38B000',
            icon: 'ti-calendar-event',
          },
        ].map(card => (
          <div key={card.label} style={{
            background: '#0D1428',
            border: '0.5px solid #1a2444',
            borderRadius: '10px',
            padding: '14px',
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              color: '#4a6a9a',
              marginBottom: '8px',
            }}>
              <i className={`ti ${card.icon}`}
                 style={{ fontSize: '14px' }}
                 aria-hidden="true" />
              {card.label}
            </div>
            <div style={{
              fontSize: '20px',
              fontWeight: 500,
              color: card.color,
              lineHeight: 1,
              marginBottom: '4px',
            }}>
              {card.value}
            </div>
            <div style={{ fontSize: '10px', color: '#4a6a9a' }}>
              {card.sub}
            </div>
          </div>
        ))}
      </div>

      {/* ── Daily bar chart ──────────────────────────────── */}
      <ChartCard
        title={`Predicted vs actual — daily energy (${filterLabel[filter]})${chartLoading ? ' — loading...' : ''}`}
        legend={[
          { color: '#0066FF', label: 'Predicted' },
          { color: '#38B000', label: 'Actual (simulation)' },
        ]}
      >
        {/* Today marker plugin */}
        <div style={{ height: '180px' }}>
          <Bar
            data={barChartData}
            options={barChartOptions as any}
            plugins={[{
              id: 'todayMarker',
              afterDraw(chart: any) {
                const { ctx, scales, chartArea } = chart
                if (!scales.x) return
                // Mark bar index 6 as "today"
                const todayX = scales.x.getPixelForValue(6)
                ctx.save()
                ctx.fillStyle = '#0066FF22'
                ctx.beginPath()
                ctx.roundRect?.(
                  todayX - 18, chartArea.top,
                  36, chartArea.bottom - chartArea.top, 4
                )
                ctx.fill()
                ctx.fillStyle = '#4d9fff'
                ctx.font = '10px Inter'
                ctx.textAlign = 'center'
                ctx.fillText('today', todayX, chartArea.top - 4)
                ctx.restore()
              },
            }]}
          />
        </div>

        {/* Future forecast label */}
        <div style={{
          display: 'flex',
          justifyContent: 'flex-end',
          marginTop: '6px',
          fontSize: '10px',
          color: '#4a6a9a',
          gap: '8px',
          alignItems: 'center',
        }}>
          <div style={{
            width: '8px', height: '8px',
            borderRadius: '2px',
            background: '#0066FF44',
          }} />
          Future (predicted only — no actual yet)
        </div>
      </ChartCard>

      {/* ── Monthly trend + Error distribution ──────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '12px',
      }}>
        <ChartCard
          title="Monthly energy trend — 2025"
          legend={[
            { color: '#0066FF', label: 'Predicted' },
            { color: '#38B000', label: 'Actual', dashed: true },
          ]}
        >
          <div style={{ height: '160px' }}>
            <Line
              data={monthlyChartData}
              options={monthlyChartOptions as any}
            />
          </div>

          {/* Summer closure annotation */}
          <div style={{
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: '0.5px solid #1a2444',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '10px',
            color: '#4a6a9a',
          }}>
            <i className="ti ti-info-circle"
               style={{ fontSize: '13px', color: '#4d9fff' }}
               aria-hidden="true" />
            Summer closure (Jul–Aug): zero consumption expected.
            Semester resumes September.
          </div>
        </ChartCard>

        <ChartCard title="Error distribution — occupied hours">
          <div style={{ height: '140px' }}>
            <Bar
              data={errorChartData}
              options={errorChartOptions as any}
            />
          </div>

          {/* Distribution stats */}
          <div style={{
            display: 'flex',
            gap: '8px',
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: '0.5px solid #1a2444',
          }}>
            {[
              { label: 'Mean error', value: '+0.12 kWh', color: '#38B000' },
              { label: 'Std deviation', value: '0.54 kWh', color: '#4d9fff' },
              { label: 'Distribution', value: 'Near-Gaussian', color: '#c8d8f0' },
            ].map(item => (
              <div key={item.label} style={{
                flex: 1,
                textAlign: 'center',
                padding: '5px',
                background: '#0B1020',
                borderRadius: '5px',
              }}>
                <div style={{
                  fontSize: '12px',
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
      </div>

      {/* ── History table ────────────────────────────────── */}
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
          Daily prediction accuracy log
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '11px',
          }}>
            <thead>
              <tr style={{ borderBottom: '0.5px solid #1a2444' }}>
                {[
                  'Date',
                  'Status',
                  'Predicted kWh',
                  'Actual kWh',
                  'Error kWh',
                  'Error %',
                  'MAE',
                  'R²',
                  'Quality',
                ].map(h => (
                  <th key={h} style={{
                    padding: '7px 10px',
                    textAlign: h === 'Date' || h === 'Status'
                      ? 'left' : 'right',
                    color: '#4a6a9a',
                    fontWeight: 500,
                    whiteSpace: 'nowrap',
                  }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day, i) => {
                const error    = day.total_predicted_kwh - day.total_actual_kwh
                const errorPct = day.total_actual_kwh > 0
                  ? (error / day.total_actual_kwh * 100) : 0
                const isToday  = i === 6

                return (
                  <tr
                    key={day.date}
                    style={{
                      borderBottom: '0.5px solid #1a244433',
                      background: isToday
                        ? '#0066FF08'
                        : !day.occupied
                          ? '#0B102088'
                          : 'transparent',
                    }}
                  >
                    {/* Date */}
                    <td style={{
                      padding: '6px 10px',
                      color: isToday ? '#4d9fff' : '#7a9ac0',
                      fontWeight: isToday ? 500 : 400,
                      whiteSpace: 'nowrap',
                    }}>
                      {day.date}
                      {isToday && (
                        <span style={{
                          marginLeft: '6px',
                          fontSize: '9px',
                          padding: '1px 5px',
                          borderRadius: '3px',
                          background: '#0066FF22',
                          color: '#4d9fff',
                        }}>
                          today
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td style={{ padding: '6px 10px' }}>
                      <span style={{
                        fontSize: '10px',
                        padding: '1px 7px',
                        borderRadius: '4px',
                        background: day.occupied
                          ? '#38B00022' : '#1a2444',
                        color: day.occupied
                          ? '#38B000' : '#4a6a9a',
                      }}>
                        {day.occupied ? 'occupied' : 'closed'}
                      </span>
                    </td>

                    {/* Predicted */}
                    <td style={{
                      padding: '6px 10px',
                      textAlign: 'right',
                      color: day.occupied ? '#c8d8f0' : '#2a3a64',
                    }}>
                      {day.occupied
                        ? day.total_predicted_kwh.toFixed(2)
                        : '—'}
                    </td>

                    {/* Actual */}
                    <td style={{
                      padding: '6px 10px',
                      textAlign: 'right',
                      color: day.occupied ? '#38B000' : '#2a3a64',
                    }}>
                      {day.occupied
                        ? day.total_actual_kwh.toFixed(2)
                        : '—'}
                    </td>

                    {/* Error */}
                    <td style={{
                      padding: '6px 10px',
                      textAlign: 'right',
                      color: day.occupied
                        ? Math.abs(error) < 1 ? '#38B000'
                          : Math.abs(error) < 2 ? '#F39C12'
                          : '#E74C3C'
                        : '#2a3a64',
                    }}>
                      {day.occupied
                        ? `${error >= 0 ? '+' : ''}${error.toFixed(2)}`
                        : '—'}
                    </td>

                    {/* Error % */}
                    <td style={{
                      padding: '6px 10px',
                      textAlign: 'right',
                      color: day.occupied
                        ? Math.abs(errorPct) < 5 ? '#38B000'
                          : Math.abs(errorPct) < 10 ? '#F39C12'
                          : '#E74C3C'
                        : '#2a3a64',
                    }}>
                      {day.occupied
                        ? `${errorPct >= 0 ? '+' : ''}${errorPct.toFixed(1)}%`
                        : '—'}
                    </td>

                    {/* MAE */}
                    <td style={{
                      padding: '6px 10px',
                      textAlign: 'right',
                      color: day.occupied ? '#c8d8f0' : '#2a3a64',
                    }}>
                      {day.occupied ? day.mae.toFixed(3) : '—'}
                    </td>

                    {/* R² */}
                    <td style={{
                      padding: '6px 10px',
                      textAlign: 'right',
                      color: day.occupied
                        ? r2Color(day.r2) : '#2a3a64',
                      fontWeight: day.occupied ? 500 : 400,
                    }}>
                      {day.occupied ? day.r2.toFixed(4) : '—'}
                    </td>

                    {/* Quality badge */}
                    <td style={{
                      padding: '6px 10px',
                      textAlign: 'right',
                    }}>
                      {day.occupied ? (
                        <span style={{
                          fontSize: '10px',
                          padding: '1px 7px',
                          borderRadius: '4px',
                          background:
                            day.r2 >= 0.95 ? '#38B00022'
                            : day.r2 >= 0.85 ? '#F39C1222'
                            : '#E74C3C22',
                          color:
                            day.r2 >= 0.95 ? '#38B000'
                            : day.r2 >= 0.85 ? '#F39C12'
                            : '#E74C3C',
                        }}>
                          {day.r2 >= 0.95 ? 'Excellent'
                           : day.r2 >= 0.85 ? 'Good'
                           : 'Poor'}
                        </span>
                      ) : (
                        <span style={{
                          fontSize: '10px',
                          color: '#2a3a64',
                        }}>
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>

            {/* Summary footer */}
            <tfoot>
              <tr style={{ borderTop: '0.5px solid #1a2444' }}>
                <td colSpan={2} style={{
                  padding: '8px 10px',
                  color: '#7a9ac0',
                  fontWeight: 500,
                  fontSize: '11px',
                }}>
                  AVERAGES (occupied days)
                </td>
                <td style={{
                  padding: '8px 10px',
                  textAlign: 'right',
                  color: '#4d9fff',
                  fontWeight: 500,
                }}>
                  {(days.filter(d => d.occupied)
                    .reduce((s, d) => s + d.total_predicted_kwh, 0)
                    / days.filter(d => d.occupied).length
                  ).toFixed(2)}
                </td>
                <td style={{
                  padding: '8px 10px',
                  textAlign: 'right',
                  color: '#38B000',
                  fontWeight: 500,
                }}>
                  {(days.filter(d => d.occupied)
                    .reduce((s, d) => s + d.total_actual_kwh, 0)
                    / days.filter(d => d.occupied).length
                  ).toFixed(2)}
                </td>
                <td colSpan={2} />
                <td style={{
                  padding: '8px 10px',
                  textAlign: 'right',
                  color: '#c8d8f0',
                  fontWeight: 500,
                }}>
                  {summary.avg_mae.toFixed(3)}
                </td>
                <td style={{
                  padding: '8px 10px',
                  textAlign: 'right',
                  color: '#38B000',
                  fontWeight: 600,
                }}>
                  {summary.avg_r2.toFixed(4)}
                </td>
                <td style={{
                  padding: '8px 10px',
                  textAlign: 'right',
                }}>
                  <span style={{
                    fontSize: '10px',
                    padding: '1px 7px',
                    borderRadius: '4px',
                    background: '#38B00022',
                    color: '#38B000',
                  }}>
                    Excellent
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

    </div>
  )
}