// src/components/cards/AccuracyCard.tsx

interface AccuracyCardProps {
  label: string
  value: string | number
  description: string
  good: boolean      // true = green, false = orange
  icon: string
}

export default function AccuracyCard({
  label, value, description, good, icon
}: AccuracyCardProps) {
  const color = good ? '#38B000' : '#F39C12'
  const bg    = good ? '#38B00018' : '#F39C1218'

  return (
    <div style={{
      background: '#0D1428',
      border: `0.5px solid ${color}33`,
      borderRadius: '10px',
      padding: '14px',
      display: 'flex',
      alignItems: 'center',
      gap: '14px',
    }}>
      {/* Icon circle */}
      <div style={{
        width: '40px',
        height: '40px',
        borderRadius: '10px',
        background: bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}>
        <i className={`ti ${icon}`}
           style={{ fontSize: '20px', color }}
           aria-hidden="true" />
      </div>

      {/* Text */}
      <div style={{ flex: 1 }}>
        <div style={{
          fontSize: '11px',
          color: '#4a6a9a',
          marginBottom: '4px',
        }}>
          {label}
        </div>
        <div style={{
          fontSize: '20px',
          fontWeight: 500,
          color,
          lineHeight: 1,
          marginBottom: '3px',
        }}>
          {value}
        </div>
        <div style={{ fontSize: '10px', color: '#4a6a9a' }}>
          {description}
        </div>
      </div>
    </div>
  )
}