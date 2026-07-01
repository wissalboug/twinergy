// src/components/charts/EnergyStackChart.tsx
import { Line } from 'react-chartjs-2'
import type { HourSchedule } from '../../types'

interface EnergyStackChartProps {
  schedule: HourSchedule[]
}

export default function EnergyStackChart({ schedule }: EnergyStackChartProps) {

  const hourLabels = schedule.map(r =>
    `${r.hour.toString().padStart(2, '0')}h`
  )

  // Direct solar = minimum of solar and load
  const solarDirect = schedule.map(r =>
    Math.min(r.solar, r.load)
  )

  const data = {
    labels: hourLabels,
    datasets: [
      {
        label: 'Solar PV (direct)',
        data: solarDirect,
        backgroundColor: '#F39C12BB',
        borderColor: '#F39C12',
        borderWidth: 0.5,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
      },
      {
        label: 'Battery discharge',
        data: schedule.map(r => r.discharge),
        backgroundColor: '#38B000BB',
        borderColor: '#38B000',
        borderWidth: 0.5,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
      },
      {
        label: 'Grid import',
        data: schedule.map(r => r.grid),
        backgroundColor: '#4d9fffBB',
        borderColor: '#4d9fff',
        borderWidth: 0.5,
        fill: true,
        tension: 0.4,
        pointRadius: 0,
      },
      {
        label: 'Building load',
        data: schedule.map(r => r.load),
        borderColor: '#E74C3C',
        borderWidth: 2.5,
        fill: false,
        tension: 0.4,
        pointRadius: 2,
        pointHoverRadius: 5,
        backgroundColor: 'transparent',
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
        stacked: true,
      },
      y: {
        grid: { color: '#1a2444' },
        stacked: true,
        ticks: {
          callback: (v: any) => `${v} kW`,
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) =>
            ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(2)} kW`,
        },
      },
    },
  }

  return <Line data={data} options={options as any} />
}