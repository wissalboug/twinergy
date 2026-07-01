// src/components/layout/LoadingScreen.tsx
export default function LoadingScreen() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      height: '60vh',
      gap: '16px',
    }}>
      {/* Spinner */}
      <div style={{
        width: '40px',
        height: '40px',
        border: '3px solid #1a2444',
        borderTop: '3px solid #0066FF',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
      }} />

      <div style={{ fontSize: '13px', color: '#4a6a9a' }}>
        Loading data...
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}