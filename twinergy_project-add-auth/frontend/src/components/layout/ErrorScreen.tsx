// src/components/layout/ErrorScreen.tsx
interface ErrorScreenProps {
  message: string
}

export default function ErrorScreen({ message }: ErrorScreenProps) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '60vh',
      gap: '12px',
    }}>
      <i className="ti ti-alert-circle"
         style={{ fontSize: '48px', color: '#E74C3C' }}
         aria-hidden="true" />
      <div style={{
        fontSize: '14px',
        fontWeight: 500,
        color: '#c8d8f0',
      }}>
        Cannot connect to backend
      </div>
      <div style={{
        fontSize: '12px',
        color: '#4a6a9a',
        maxWidth: '360px',
        textAlign: 'center',
        lineHeight: 1.6,
      }}>
        {message}
      </div>
      <div style={{
        fontSize: '11px',
        color: '#4a6a9a',
        padding: '8px 14px',
        background: '#1a2444',
        borderRadius: '6px',
        fontFamily: 'monospace',
      }}>
        Make sure the backend is running on localhost:8000
      </div>
    </div>
  )
}