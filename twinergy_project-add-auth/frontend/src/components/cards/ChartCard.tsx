// src/components/cards/ChartCard.tsx

interface LegendItem {
  color: string
  label: string
  dashed?: boolean
}

interface ChartCardProps {
  title: string
  legend?: LegendItem[]
  children: React.ReactNode
  style?: React.CSSProperties
}

export default function ChartCard({
  title, legend, children, style
}: ChartCardProps) {
  return (
    <div style={{
      background: '#0D1428',
      border: '0.5px solid #1a2444',
      borderRadius: '10px',
      padding: '14px',
      ...style,
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '14px',
      }}>
        <span style={{
          fontSize: '12px',
          fontWeight: 500,
          color: '#c8d8f0',
        }}>
          {title}
        </span>

        {/* Legend */}
        {legend && (
          <div style={{ display: 'flex', gap: '12px' }}>
            {legend.map(item => (
              <div key={item.label} style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '10px',
                color: '#4a6a9a',
              }}>
                <div style={{
                  width: '20px',
                  height: '2px',
                  background: item.color,
                  borderRadius: '1px',
                  borderTop: item.dashed
                    ? `2px dashed ${item.color}`
                    : undefined,
                  opacity: item.dashed ? 1 : undefined,
                }} />
                {item.label}
              </div>
            ))}
          </div>
        )}
      </div>

      {children}
    </div>
  )
}