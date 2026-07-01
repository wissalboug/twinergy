// src/utils/helpers.ts

export function r2Color(r2: number): string {
  return r2 >= 0.95 ? '#38B000'
       : r2 >= 0.85 ? '#F39C12'
       : '#E74C3C'
}

export function formatHour(h: number): string {
  return `${h.toString().padStart(2, '0')}h`
}

export function tariffColor(period: string): string {
  return period === 'nuit'   ? '#3498DB'
       : period === 'pointe' ? '#E74C3C'
       : '#F39C12'
}

export function tariffLabel(period: string): string {
  return period === 'nuit'   ? 'Nuit'
       : period === 'pointe' ? 'Pointe ⚡'
       : 'Pleines'
}