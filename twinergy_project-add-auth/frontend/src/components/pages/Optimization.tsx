// src/pages/Optimization.tsx
import { useState, useEffect } from 'react'
import ChartCard     from '../cards/ChartCard'
import KPICard       from '../cards/KPICard'
import SOCChart      from '../charts/SOCChart'
import BatteryChart  from '../charts/BatteryChart'
import EnergyStackChart from '../charts/EnergyStackChart'
import CostCompareChart from '../charts/CostCompareChart'
import { getOptimization } from '../../services/api'
import type { OptimizationResponse } from '../../types'
import { useDemo } from '../../context/DemoContext'

// Battery config constants
const SOC_MIN     = 0.10
const SOC_MAX     = 0.90
const SOC_INITIAL = 0.50
const E_CAP       = 50   // kWh
const P_BAT_MAX   = 10   // kW

// Tariff period label helper
function tariffLabel(period: string): string {
  return period === 'nuit'    ? 'Nuit'
       : period === 'pointe'  ? 'Pointe ⚡'
       : 'Pleines'
}

// Tariff period color helper
function tariffColor(period: string): string {
  return period === 'nuit'    ? '#3498DB'
       : period === 'pointe'  ? '#E74C3C'
       : '#F39C12'
}

// Battery state label helper
function batteryState(b_charge: number, b_discharge: number): string {
  return b_charge    ? '↑ Charge'
       : b_discharge ? '↓ Discharge'
       : '— Idle'
}

function batteryStateColor(b_charge: number, b_discharge: number): string {
  return b_charge    ? '#38B000'
       : b_discharge ? '#8E44AD'
       : '#4a6a9a'
}

export default function Optimization() {
  const { demoEnabled } = useDemo()
  const [opt, setOpt]         = useState<OptimizationResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    getOptimization()
      .then(setOpt)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [demoEnabled])

  if (loading) return <div style={{ padding: '20px', color: '#c8d8f0' }}>Loading...</div>
  if (error)   return <div style={{ padding: '20px', color: '#E74C3C' }}>Error: {error}</div>
  if (!opt)    return null

  const cost = opt.cost
  const kpis = opt.kpis
  const sch  = opt.schedule

  // Compute cost breakdown by tariff period
  const costByPeriod = {
    nuit:    sch.filter(r => r.tariff === 'nuit')
               .reduce((s, r) => s + r.hourly_cost, 0),
    pleines: sch.filter(r => r.tariff === 'pleines')
               .reduce((s, r) => s + r.hourly_cost, 0),
    pointe:  sch.filter(r => r.tariff === 'pointe')
               .reduce((s, r) => s + r.hourly_cost, 0),
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

      {/* ── Top bar ─────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <span style={{
          fontSize: '15px', fontWeight: 500, color: '#c8d8f0'
        }}>
          Optimization
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '11px', color: '#4a6a9a' }}>
            14 January 2025 · Day-ahead · SONELGAZ Tarif 41
          </span>
          {/* Solver status badge */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            background: opt.status === 'optimal'
              ? '#38B00022' : '#E74C3C22',
            color: opt.status === 'optimal'
              ? '#38B000' : '#E74C3C',
            fontSize: '10px',
            padding: '3px 10px',
            borderRadius: '20px',
            border: `0.5px solid ${opt.status === 'optimal'
              ? '#38B00044' : '#E74C3C44'}`,
          }}>
            <i className={`ti ${opt.status === 'optimal'
              ? 'ti-circle-check' : 'ti-alert-circle'}`}
              style={{ fontSize: '12px' }}
              aria-hidden="true"
            />
            {opt.status === 'optimal'
              ? 'Optimal solution found' : 'Infeasible'}
          </div>
        </div>
      </div>

      {/* ── KPI cards ─────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(5, 1fr)',
        gap: '10px',
      }}>
        <KPICard
          label="Optimized cost"
          value={cost.optimized.toFixed(2)}
          unit="DA / day"
          badge={`↓ ${cost.savings_vs_naive_pct}% vs baseline`}
          badgeColor="green"
          icon="ti-coin"
        />
        <KPICard
          label="Savings vs naive"
          value={(cost.naive - cost.optimized).toFixed(2)}
          unit="DA saved today"
          badge={`${cost.savings_vs_naive_pct}% reduction`}
          badgeColor="green"
          icon="ti-trending-down"
        />
        <KPICard
          label="Self-consumption"
          value={`${kpis.self_consumption_pct}%`}
          unit="Solar energy used"
          badge="of total solar"
          badgeColor="blue"
          icon="ti-sun"
        />
        <KPICard
          label="Self-sufficiency"
          value={`${kpis.self_sufficiency_pct}%`}
          unit="Load from local src"
          badge="solar + battery"
          badgeColor="blue"
          icon="ti-home"
        />
        <KPICard
          label="Peak grid demand"
          value={kpis.peak_grid_kw.toFixed(1)}
          unit="kW (max hour)"
          badge={`${kpis.total_grid_kwh.toFixed(1)} kWh total`}
          badgeColor="orange"
          icon="ti-bolt"
        />
      </div>

      {/* ── Battery SOC trajectory ─────────────────────── */}
      <ChartCard
        title="Battery State of Charge — 24h trajectory"
        legend={[
          { color: '#38B000', label: 'SOC (%)' },
          { color: '#4d9fff', label: 'Max 90%', dashed: true },
          { color: '#E74C3C', label: 'Min 10%', dashed: true },
          { color: '#F39C12', label: 'Initial 50%', dashed: true },
        ]}
      >
        {/* Battery info strip */}
        <div style={{
          display: 'flex',
          gap: '20px',
          marginBottom: '10px',
          padding: '8px 10px',
          background: '#0B1020',
          borderRadius: '6px',
          fontSize: '11px',
          color: '#4a6a9a',
        }}>
          {[
            { label: 'Capacity', value: `${E_CAP} kWh` },
            { label: 'Usable',   value: `${(SOC_MAX - SOC_MIN) * E_CAP} kWh` },
            { label: 'Max power', value: `${P_BAT_MAX} kW` },
            { label: 'η charge', value: '95%' },
            { label: 'η discharge', value: '95%' },
            {
              label: 'Total charged',
              value: `${kpis.total_charge_kwh.toFixed(1)} kWh`
            },
            {
              label: 'Total discharged',
              value: `${kpis.total_discharge_kwh.toFixed(1)} kWh`
            },
          ].map(item => (
            <div key={item.label}>
              <span style={{ color: '#2a3a64' }}>{item.label}: </span>
              <span style={{ color: '#7a9ac0', fontWeight: 500 }}>
                {item.value}
              </span>
            </div>
          ))}
        </div>

        <div style={{ height: '180px' }}>
          <SOCChart
            schedule={sch}
            socMin={SOC_MIN}
            socMax={SOC_MAX}
            socInitial={SOC_INITIAL}
          />
        </div>
      </ChartCard>

      {/* ── Battery chart + Energy stack ──────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '12px',
      }}>
        <ChartCard
          title="Battery charge / discharge schedule"
          legend={[
            { color: '#38B000', label: 'Charging ↑' },
            { color: '#8E44AD', label: 'Discharging ↓' },
          ]}
        >
          <div style={{ height: '170px' }}>
            <BatteryChart schedule={sch} />
          </div>
          {/* Period annotation */}
          <div style={{
            display: 'flex',
            gap: '12px',
            marginTop: '6px',
            justifyContent: 'flex-end',
            fontSize: '10px',
            color: '#4a6a9a',
          }}>
            <span style={{ color: '#3498DB' }}>
              ◼ Nuit: charge from grid
            </span>
            <span style={{ color: '#F39C12' }}>
              ◼ Pleines: charge from solar
            </span>
            <span style={{ color: '#E74C3C' }}>
              ◼ Pointe: discharge
            </span>
          </div>
        </ChartCard>

        <ChartCard
          title="Energy supply stack"
          legend={[
            { color: '#F39C12', label: 'Solar PV' },
            { color: '#38B000', label: 'Battery' },
            { color: '#4d9fff', label: 'Grid' },
            { color: '#E74C3C', label: 'Load', dashed: true },
          ]}
        >
          <div style={{ height: '170px' }}>
            <EnergyStackChart schedule={sch} />
          </div>
          {/* KPI strip */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-around',
            marginTop: '6px',
            fontSize: '10px',
          }}>
            {[
              {
                label: 'Solar',
                value: `${kpis.total_solar_kwh.toFixed(1)} kWh`,
                color: '#F39C12'
              },
              {
                label: 'Battery',
                value: `${kpis.total_discharge_kwh.toFixed(1)} kWh`,
                color: '#38B000'
              },
              {
                label: 'Grid',
                value: `${kpis.total_grid_kwh.toFixed(1)} kWh`,
                color: '#4d9fff'
              },
              {
                label: 'Curtailed',
                value: `${kpis.total_curtail_kwh.toFixed(1)} kWh`,
                color: '#4a6a9a'
              },
            ].map(item => (
              <div key={item.label} style={{
                textAlign: 'center',
                padding: '4px 8px',
                background: '#0B1020',
                borderRadius: '5px',
              }}>
                <div style={{ color: item.color, fontWeight: 500 }}>
                  {item.value}
                </div>
                <div style={{ color: '#4a6a9a', marginTop: '1px' }}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>

      {/* ── Cost comparison ─────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '2fr 1fr',
        gap: '12px',
      }}>
        <ChartCard title="Cost comparison — three scenarios">
          <div style={{ height: '160px' }}>
            <CostCompareChart cost={cost} />
          </div>
          {/* Savings annotations */}
          <div style={{
            display: 'flex',
            gap: '10px',
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: '0.5px solid #1a2444',
          }}>
            {[
              {
                label: 'vs No solar/battery',
                value: `↓ ${cost.savings_vs_naive_pct}%`,
                sub: `${(cost.naive - cost.optimized).toFixed(2)} DA saved`,
                color: '#38B000',
              },
              {
                label: 'vs Solar only',
                value: `↓ ${cost.savings_vs_solar_pct}%`,
                sub: `${(cost.solar_only - cost.optimized).toFixed(2)} DA saved`,
                color: '#4d9fff',
              },
              {
                label: 'Battery contribution',
                value: `${((cost.solar_only - cost.optimized) /
                           cost.naive * 100).toFixed(1)}%`,
                sub: 'of total savings from battery',
                color: '#F39C12',
              },
            ].map(item => (
              <div key={item.label} style={{
                flex: 1,
                padding: '8px 10px',
                background: '#0B1020',
                borderRadius: '6px',
                border: `0.5px solid ${item.color}22`,
              }}>
                <div style={{
                  fontSize: '18px',
                  fontWeight: 500,
                  color: item.color,
                }}>
                  {item.value}
                </div>
                <div style={{ fontSize: '10px', color: '#4a6a9a', marginTop: '2px' }}>
                  {item.label}
                </div>
                <div style={{ fontSize: '10px', color: '#7a9ac0', marginTop: '2px' }}>
                  {item.sub}
                </div>
              </div>
            ))}
          </div>
        </ChartCard>

        {/* Tariff cost breakdown */}
        <ChartCard title="Cost by tariff period">
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            marginTop: '4px',
          }}>
            {[
              {
                period: 'Nuit',
                hours: '00h–06h, 23h',
                cost: costByPeriod.nuit,
                price: '1.0240',
                color: '#3498DB',
              },
              {
                period: 'Pleines',
                hours: '06h–17h, 21h–23h',
                cost: costByPeriod.pleines,
                price: '1.9376',
                color: '#F39C12',
              },
              {
                period: 'Pointe ⚡',
                hours: '17h–21h',
                cost: costByPeriod.pointe,
                price: '8.7202',
                color: '#E74C3C',
              },
            ].map(item => {
              const pct = cost.optimized > 0
                ? (item.cost / cost.optimized * 100)
                : 0
              return (
                <div key={item.period} style={{
                  padding: '10px',
                  background: '#0B1020',
                  borderRadius: '6px',
                  border: `0.5px solid ${item.color}22`,
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: '6px',
                  }}>
                    <span style={{
                      fontSize: '12px',
                      fontWeight: 500,
                      color: item.color,
                    }}>
                      {item.period}
                    </span>
                    <span style={{
                      fontSize: '13px',
                      fontWeight: 500,
                      color: '#c8d8f0',
                    }}>
                      {item.cost.toFixed(2)} DA
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div style={{
                    height: '4px',
                    background: '#1a2444',
                    borderRadius: '2px',
                    marginBottom: '5px',
                  }}>
                    <div style={{
                      height: '4px',
                      width: `${Math.min(100, pct)}%`,
                      background: item.color,
                      borderRadius: '2px',
                      transition: 'width 0.3s ease',
                    }} />
                  </div>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '10px',
                    color: '#4a6a9a',
                  }}>
                    <span>{item.hours}</span>
                    <span>{item.price} DA/kWh · {pct.toFixed(1)}%</span>
                  </div>
                </div>
              )
            })}

            {/* Total */}
            <div style={{
              padding: '8px 10px',
              background: '#38B00010',
              borderRadius: '6px',
              border: '0.5px solid #38B00030',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <span style={{
                fontSize: '11px', fontWeight: 500, color: '#7a9ac0'
              }}>
                Total optimized
              </span>
              <span style={{
                fontSize: '15px', fontWeight: 500, color: '#38B000'
              }}>
                {cost.optimized.toFixed(2)} DA
              </span>
            </div>
          </div>
        </ChartCard>
      </div>

      {/* ── Hourly schedule table ──────────────────────── */}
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
          Hourly MILP schedule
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
                  'Hour', 'Tariff', 'Load kW', 'Solar kW',
                  'Grid kW', 'Charge kW', 'Discharge kW',
                  'SOC %', 'State', 'Cost DA',
                ].map(h => (
                  <th key={h} style={{
                    padding: '6px 8px',
                    textAlign: 'right',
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
              {sch.map(row => (
                <tr
                  key={row.hour}
                  style={{
                    borderBottom: '0.5px solid #1a244444',
                    background: row.tariff === 'pointe'
                      ? '#E74C3C08'
                      : row.tariff === 'nuit'
                        ? '#3498DB08'
                        : 'transparent',
                  }}
                >
                  <td style={{
                    padding: '5px 8px',
                    color: '#7a9ac0',
                    fontWeight: 500,
                  }}>
                    {row.hour.toString().padStart(2, '0')}h
                  </td>
                  <td style={{
                    padding: '5px 8px',
                    textAlign: 'right',
                  }}>
                    <span style={{
                      fontSize: '10px',
                      padding: '1px 6px',
                      borderRadius: '3px',
                      background: tariffColor(row.tariff) + '22',
                      color: tariffColor(row.tariff),
                    }}>
                      {tariffLabel(row.tariff)}
                    </span>
                  </td>
                  {[row.load, row.solar, row.grid,
                    row.charge, row.discharge].map((val, i) => (
                    <td key={i} style={{
                      padding: '5px 8px',
                      textAlign: 'right',
                      color: val > 0 ? '#c8d8f0' : '#2a3a64',
                    }}>
                      {val.toFixed(2)}
                    </td>
                  ))}
                  <td style={{
                    padding: '5px 8px',
                    textAlign: 'right',
                    color: '#38B000',
                  }}>
                    {(row.soc * 100).toFixed(1)}%
                  </td>
                  <td style={{
                    padding: '5px 8px',
                    textAlign: 'right',
                    color: batteryStateColor(row.b_charge, row.b_discharge),
                    fontWeight: 500,
                  }}>
                    {batteryState(row.b_charge, row.b_discharge)}
                  </td>
                  <td style={{
                    padding: '5px 8px',
                    textAlign: 'right',
                    color: row.tariff === 'pointe'
                      ? '#E74C3C' : '#c8d8f0',
                    fontWeight: row.tariff === 'pointe' ? 500 : 400,
                  }}>
                    {row.hourly_cost.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            {/* Totals row */}
            <tfoot>
              <tr style={{ borderTop: '0.5px solid #1a2444' }}>
                <td colSpan={2} style={{
                  padding: '7px 8px',
                  color: '#7a9ac0',
                  fontWeight: 500,
                  fontSize: '11px',
                }}>
                  TOTAL
                </td>
                <td style={{
                  padding: '7px 8px',
                  textAlign: 'right',
                  color: '#c8d8f0',
                  fontWeight: 500,
                }}>
                  {kpis.total_load_kwh.toFixed(2)}
                </td>
                <td style={{
                  padding: '7px 8px',
                  textAlign: 'right',
                  color: '#F39C12',
                  fontWeight: 500,
                }}>
                  {kpis.total_solar_kwh.toFixed(2)}
                </td>
                <td style={{
                  padding: '7px 8px',
                  textAlign: 'right',
                  color: '#4d9fff',
                  fontWeight: 500,
                }}>
                  {kpis.total_grid_kwh.toFixed(2)}
                </td>
                <td style={{
                  padding: '7px 8px',
                  textAlign: 'right',
                  color: '#38B000',
                  fontWeight: 500,
                }}>
                  {kpis.total_charge_kwh.toFixed(2)}
                </td>
                <td style={{
                  padding: '7px 8px',
                  textAlign: 'right',
                  color: '#8E44AD',
                  fontWeight: 500,
                }}>
                  {kpis.total_discharge_kwh.toFixed(2)}
                </td>
                <td colSpan={2} />
                <td style={{
                  padding: '7px 8px',
                  textAlign: 'right',
                  color: '#38B000',
                  fontWeight: 600,
                  fontSize: '12px',
                }}>
                  {cost.optimized.toFixed(2)} DA
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

    </div>
  )
}