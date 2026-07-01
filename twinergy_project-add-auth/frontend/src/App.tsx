// src/App.tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { SettingsProvider } from './context/SettingsContext'
import { DemoProvider, useDemo } from './context/DemoContext'
import Sidebar      from './components/layout/Sidebar'
import Dashboard    from './components/pages/Dashboard'
import Forecast     from './components/pages/Forecast'
import Optimization from './components/pages/Optimization'
import History      from './components/pages/History'
import Settings     from './components/pages/Settings'
import Login        from './components/pages/Login'

// ── Demo banner (unchanged) ───────────────────────────────────────────────────
function DemoBanner() {
  const { demoEnabled, demoDate } = useDemo()
  if (!demoEnabled || !demoDate) return null
  const label = new Date(demoDate + 'T00:00:00').toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
  return (
    <div style={{
      background:   '#F39C1218',
      borderBottom: '0.5px solid #F39C1266',
      padding:      '7px 24px',
      fontSize:     '11px',
      color:        '#F39C12',
      display:      'flex',
      alignItems:   'center',
      gap:          '8px',
      flexShrink:    0,
    }}>
      <i className="ti ti-alert-triangle" style={{ fontSize: '13px' }} aria-hidden="true" />
      Demo Mode Active — Simulating {label}
    </div>
  )
}

// ── Auth gate: shows spinner → Login → or the full app ───────────────────────
// SettingsProvider is intentionally outside the gate because it only reads
// localStorage (no API calls), so it's safe to mount before login.
// DemoProvider makes an API call on mount, so it lives inside the gate.
function AuthGate() {
  const { token, loading } = useAuth()

  // While verifying a stored token on startup, show a brief loading state
  // instead of flashing the Login page.
  if (loading) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', background: '#0B1020',
        fontSize: '12px', color: '#4a6a9a',
        gap: '8px',
      }}>
        <i className="ti ti-loader-2" style={{ fontSize: '18px' }} aria-hidden="true" />
        Loading…
      </div>
    )
  }

  // Not authenticated — show only the login page
  if (!token) {
    return <Login />
  }

  // Authenticated — render the full app with all providers that need the token
  return (
    <DemoProvider>
      <BrowserRouter>
        <div style={{
          display:    'flex',
          height:     '100vh',
          background: '#0B1020',
          overflow:   'hidden',
        }}>
          <Sidebar />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <DemoBanner />
            <main style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
              <Routes>
                <Route path="/"             element={<Dashboard />} />
                <Route path="/forecast"     element={<Forecast />} />
                <Route path="/optimization" element={<Optimization />} />
                <Route path="/history"      element={<History />} />
                <Route path="/settings"     element={<Settings />} />
              </Routes>
            </main>
          </div>
        </div>
      </BrowserRouter>
    </DemoProvider>
  )
}

// ── Root ──────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <AuthGate />
      </SettingsProvider>
    </AuthProvider>
  )
}
