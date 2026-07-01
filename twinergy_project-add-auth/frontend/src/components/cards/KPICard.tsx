// src/components/cards/KPICard.tsx

interface KPICardProps {
  label: string
  value: string | number
  unit?: string
  badge?: string
  badgeColor?: 'blue' | 'green' | 'orange' | 'muted'
  icon: string
}

const badgeStyles: Record<string, React.CSSProperties> = {
  blue:   { background: '#0066FF22', color: '#4d9fff' },
  green:  { background: '#38B00022', color: '#38B000' },
  orange: { background: '#f0a50022', color: '#f0a500' },
  muted:  { background: '#1a2444',   color: '#4a6a9a' },
}

export default function KPICard({
  label, value, unit, badge, badgeColor = 'blue', icon
}: KPICardProps) {
  return (
    <div style={{
      background: '#0D1428',
      border: '0.5px solid #1a2444',
      borderRadius: '10px',
      padding: '14px',
    }}>
      {/* Label row */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        fontSize: '11px',
        color: '#4a6a9a',
        marginBottom: '8px',
      }}>
        <i className={`ti ${icon}`} style={{ fontSize: '14px' }}
           aria-hidden="true" />
        {label}
      </div>

      {/* Value */}
      <div style={{
        fontSize: '22px',
        fontWeight: 500,
        color: '#c8d8f0',
        lineHeight: 1,
        marginBottom: '4px',
      }}>
        {value}
      </div>

      {/* Unit */}
      {unit && (
        <div style={{ fontSize: '11px', color: '#4a6a9a', marginBottom: '6px' }}>
          {unit}
        </div>
      )}

      {/* Badge */}
      {badge && (
        <div style={{
          display: 'inline-block',
          fontSize: '10px',
          padding: '2px 8px',
          borderRadius: '4px',
          marginTop: '4px',
          ...badgeStyles[badgeColor],
        }}>
          {badge}
        </div>
      )}
    </div>
  )
}