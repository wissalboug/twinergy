// src/components/charts/CostCompareChart.tsx
import { Bar } from 'react-chartjs-2'
import type { OptimizationResponse } from '../../types'

interface CostCompareChartProps {
  cost: OptimizationResponse['cost']
}

export default function CostCompareChart({ cost }: CostCompareChartProps) {

  const data = {
    labels: [
      'No Solar\nNo Battery',
      'Solar Only\nNo Battery',
      'MILP\nOptimized',
    ],
    datasets: [{
      label: 'Daily cost (DA)',
      data: [cost.naive, cost.solar_only, cost.optimized],
      backgroundColor: ['#E74C3C99', '#F39C1299', '#38B00099'],
      borderColor:     ['#E74C3C',   '#F39C12',   '#38B000'],
      borderWidth: 1.5,
      borderRadius: 6,
      borderSkipped: false,
    }],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          callback: (_: any, i: number) => [
            'No Solar / Battery',
            'Solar Only',
            'MILP Optimized',
          ][i],
        },
      },
      y: {
        grid: { color: '#1a2444' },
        ticks: {
          callback: (v: any) => `${v} DA`,
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx: any) =>
            ` ${ctx.parsed.y.toFixed(2)} DA/day`,
        },
      },
    },
  }

  return <Bar data={data} options={options as any} />
}