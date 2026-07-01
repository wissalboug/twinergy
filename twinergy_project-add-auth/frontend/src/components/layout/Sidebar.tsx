// src/components/layout/Sidebar.tsx
import logo from '../../assets/logo.png'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  LineChart,
  BatteryCharging,
  History,
  Settings
} from 'lucide-react'
import { useSettings } from '../../context/SettingsContext'

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/' },
  { icon: LineChart, label: 'Forecast', path: '/forecast' },
  { icon: BatteryCharging, label: 'Optimization', path: '/optimization' },
  { icon: History, label: 'History', path: '/history' },
  { icon: Settings, label: 'Settings', path: '/settings' },
]

export default function Sidebar() {
  const { settings } = useSettings()
  return (
    <aside
      style={{
        width: '200px',
        background: '#0D1428',
        borderRight: '0.5px solid #1a2444',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        height: '100vh',
      }}
    >
      {/* Logo */}
      <div
        style={{
          padding: '20px 16px',
          borderBottom: '0.5px solid #1a2444',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        <img
          src={logo}
          alt="Twinergy Logo"
          style={{
            width: '100%',
            maxWidth: '168px',
            height: 'auto',
            display: 'block',
          }}
        />
      </div>

      {/* Navigation */}
      <nav style={{ padding: '12px 8px', flex: 1 }}>
        {navItems.map((item) => {
          const Icon = item.icon

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '9px 10px',
                borderRadius: '8px',
                marginBottom: '2px',
                fontSize: '12px',
                textDecoration: 'none',
                cursor: 'pointer',
                background: isActive ? '#0066FF18' : 'transparent',
                color: isActive ? '#4d9fff' : '#4a6a9a',
                transition: 'all 0.15s ease',
              })}
            >
              <Icon size={16} />
              {item.label}
            </NavLink>
          )
        })}
      </nav>

      {/* Building info */}
      <div
        style={{
          padding: '12px 16px',
          borderTop: '0.5px solid #1a2444',
        }}
      >
        <div style={{ fontSize: '10px', color: '#4a5a7a', marginBottom: '4px' }}>
          active building
        </div>
        <div style={{ fontSize: '11px', color: '#7a9ac0', fontWeight: 500 }}>
          {settings.building}
        </div>
        <div style={{ fontSize: '10px', color: '#4a5a7a', marginTop: '2px' }}>
          {settings.location}
        </div>
      </div>
    </aside>
  )
}