// src/lib/chartSetup.ts
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
)

// Global Chart.js defaults — dark theme
ChartJS.defaults.color = '#4a6a9a'
ChartJS.defaults.borderColor = '#1a2444'
ChartJS.defaults.font.family = 'Inter, system-ui, sans-serif'
ChartJS.defaults.font.size = 11
ChartJS.defaults.plugins.legend.display = false
ChartJS.defaults.plugins.tooltip.backgroundColor = '#0D1428'
ChartJS.defaults.plugins.tooltip.borderColor = '#1a2444'
ChartJS.defaults.plugins.tooltip.borderWidth = 0.5
ChartJS.defaults.plugins.tooltip.titleColor = '#c8d8f0'
ChartJS.defaults.plugins.tooltip.bodyColor = '#7a9ac0'
ChartJS.defaults.plugins.tooltip.padding = 10
ChartJS.defaults.plugins.tooltip.cornerRadius = 6