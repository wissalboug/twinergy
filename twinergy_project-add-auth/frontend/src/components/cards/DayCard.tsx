// src/components/cards/DayCard.tsx

interface DayCardProps {
  dayName: string        // "MON"
  date: string          // "Jan 14"
  energy: number        // kWh
  tempMin: number       // °C
  tempMax: number       // °C
  occupied: boolean
  isToday?: boolean
}

export default function DayCard({
  dayName, date, energy, tempMin,
  tempMax, occupied, isToday = false
}: DayCardProps) {
  return (
    <div style={{
    
      border: `0.5px solid ${isToday ? '#0066FF44' : '#1a2444'}`,
      borderRadius: '8px',
      padding: '10px 8px',
      textAlign: 'center',
      opacity: occupied ? 1 : 0.5,
      background: isToday ? '#0066FF08' : '#0D1428',
    }}>
      {/* Day name */}
      <div style={{
        fontSize: '9px',
        color: '#4a6a9a',
        marginBottom: '3px',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
      }}>
        {dayName}
      </div>

      {/* Date */}
      <div style={{
        fontSize: '11px',
        color: isToday ? '#4d9fff' : '#c8d8f0',
        fontWeight: 500,
        marginBottom: '8px',
      }}>
        {date}
      </div>

      {/* Energy value */}
      <div style={{
        fontSize: '14px',
        fontWeight: 500,
        color: occupied ? '#4d9fff' : '#2a3a64',
        marginBottom: '4px',
      }}>
        {occupied ? `${energy.toFixed(1)}` : '—'}
      </div>
      <div style={{
        fontSize: '9px',
        color: '#4a6a9a',
        marginBottom: '6px',
      }}>
        {occupied ? 'kWh' : 'closed'}
      </div>

      {/* Temperature */}
      <div style={{
        fontSize: '9px',
        color: '#4a6a9a',
        marginBottom: '6px',
      }}>
        {tempMin}° / {tempMax}°C
      </div>

      {/* Status badge */}
      <div style={{
        display: 'inline-block',
        fontSize: '8px',
        padding: '2px 6px',
        borderRadius: '4px',
        background: occupied ? '#38B00022' : '#1a2444',
        color: occupied ? '#38B000' : '#2a3a64',
        border: `0.5px solid ${occupied ? '#38B00044' : 'transparent'}`,
      }}>
        {occupied ? 'occupied' : 'closed'}
      </div>
    </div>
  )
}