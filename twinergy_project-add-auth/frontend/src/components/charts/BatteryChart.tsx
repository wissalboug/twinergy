// src/components/charts/BatteryChart.tsx
import { Bar } from 'react-chartjs-2'
import type { HourSchedule } from '../../types'

interface BatteryChartProps {
  schedule: HourSchedule[]
}

export default function BatteryChart({ schedule }: BatteryChartProps) {

  const hourLabels = schedule.map(r =>
    `${r.hour.toString().padStart(2, '0')}h`
  )

  const data = {
    labels: hourLabels,
    datasets: [
      {
        label: 'Charging ↑',
        data: schedule.map(r => r.charge),
        backgroundColor: '#38B000CC',
        borderRadius: 3,
        borderSkipped: false,
      },
      {
        label: 'Discharging ↓',
        // Negative so bars go downward
        data: schedule.map(r => -r.discharge),
        backgroundColor: '#8E44ADCC',
        borderRadius: 3,
        borderSkipped: false,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    scales: {
      x: {
        grid: { display: false },
        ticks: { maxTicksLimit: 12 },
        stacked: false,
      },
      y: {
        grid: { color: '#1a2444' },
        ticks: {
          callback: (v: any) => `${Math.abs(v)} kW`,
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) => {
            const val = Math.abs(ctx.parsed.y)
            const label = ctx.dataset.label
            return val > 0
              ? ` ${label}: ${val.toFixed(2)} kW`
              : ` Idle`
          },
        },
      },
    },
  }

  // Tariff background plugin for this chart
  const tariffPlugin = {
    id: 'tariffBg',
    beforeDraw(chart: any) {
      const { ctx, chartArea, scales } = chart
      if (!chartArea) return
      const x = scales.x
      ctx.save()
      ctx.fillStyle = '#E74C3C14'
      const x1 = x.getPixelForValue(16.5)
      const x2 = x.getPixelForValue(20.5)
      ctx.fillRect(x1, chartArea.top, x2 - x1, chartArea.bottom - chartArea.top)
      ctx.fillStyle = '#3498DB10'
      const nx1 = x.getPixelForValue(-0.5)
      const nx2 = x.getPixelForValue(5.5)
      ctx.fillRect(nx1, chartArea.top, nx2 - nx1, chartArea.bottom - chartArea.top)
      ctx.restore()
    },
  }

  return (
    <Bar
      data={data}
      options={options as any}
      plugins={[tariffPlugin]}
    />
  )
}