// src/components/cards/AlertPanel.tsx
import type { Alert } from '../../types'

const alertConfig = {
  warning: { icon: 'ti-alert-triangle', color: '#f0a500', bg: '#f0a50012' },
  info:    { icon: 'ti-info-circle',    color: '#4d9fff', bg: '#0066FF12' },
  success: { icon: 'ti-circle-check',   color: '#38B000', bg: '#38B00012' },
}

interface AlertPanelProps {
  alerts: Alert[]
}

export default function AlertPanel({ alerts }: AlertPanelProps) {
  return (
    <div style={{
      background: '#0D1428',
      border: '0.5px solid #1a2444',
      borderRadius: '10px',
      padding: '14px',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '7px',
        fontSize: '12px',
        fontWeight: 500,
        color: '#c8d8f0',
        marginBottom: '10px',
      }}>
        <i className="ti ti-bell" style={{ fontSize: '15px', color: '#4d9fff' }}
           aria-hidden="true" />
        Alerts & insights
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {alerts.map((alert, i) => {
          const cfg = alertConfig[alert.type]
          return (
            <div key={i} style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '7px',
              background: cfg.bg,
              border: `0.5px solid ${cfg.color}22`,
            }}>
              <i className={`ti ${cfg.icon}`} style={{
                fontSize: '15px',
                color: cfg.color,
                flexShrink: 0,
                marginTop: '1px',
              }} aria-hidden="true" />
              <span style={{ fontSize: '12px', color: '#7a9ac0', lineHeight: 1.5 }}>
                {alert.message}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}