// src/components/charts/SOCChart.tsx
import { Line } from 'react-chartjs-2'
import type { HourSchedule } from '../../types'

interface SOCChartProps {
  schedule: HourSchedule[]
  socMin: number
  socMax: number
  socInitial: number
}

export default function SOCChart({
  schedule, socMin, socMax, socInitial
}: SOCChartProps) {

  const hourLabels = schedule.map(r =>
    `${r.hour.toString().padStart(2, '0')}h`
  )

  const socPct    = schedule.map(r => +(r.soc * 100).toFixed(1))
  const minLine   = schedule.map(() => socMin * 100)
  const maxLine   = schedule.map(() => socMax * 100)
  const initLine  = schedule.map(() => socInitial * 100)

  const data = {
    labels: hourLabels,
    datasets: [
      {
        label: 'Battery SOC',
        data: socPct,
        borderColor: '#38B000',
        backgroundColor: '#38B00018',
        borderWidth: 2.5,
        fill: true,
        tension: 0.4,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointBackgroundColor: '#38B000',
        pointBorderColor: '#0D1428',
        pointBorderWidth: 2,
      },
      {
        label: 'SOC Max (90%)',
        data: maxLine,
        borderColor: '#4d9fff',
        borderWidth: 1.5,
        borderDash: [5, 3],
        fill: false,
        pointRadius: 0,
        tension: 0,
      },
      {
        label: 'SOC Min (10%)',
        data: minLine,
        borderColor: '#E74C3C',
        borderWidth: 1.5,
        borderDash: [5, 3],
        fill: false,
        pointRadius: 0,
        tension: 0,
      },
      {
        label: `Initial SOC (${socInitial * 100}%)`,
        data: initLine,
        borderColor: '#F39C12',
        borderWidth: 1,
        borderDash: [3, 3],
        fill: false,
        pointRadius: 0,
        tension: 0,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    scales: {
      x: {
        grid: { color: '#1a2444' },
        ticks: { maxTicksLimit: 12 },
      },
      y: {
        min: 0,
        max: 100,
        grid: { color: '#1a2444' },
        ticks: {
          callback: (v: any) => `${v}%`,
          stepSize: 20,
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            if (ctx.dataset.label === 'Battery SOC') {
              const h = schedule[ctx.dataIndex]
              const state = h.b_charge ? '↑ Charging'
                          : h.b_discharge ? '↓ Discharging'
                          : '— Idle'
              return [
                ` SOC: ${ctx.parsed.y.toFixed(1)}%`,
                ` State: ${state}`,
              ]
            }
            return ` ${ctx.dataset.label}`
          },
        },
      },
    },
  }

  return <Line data={data} options={options as any} />
}