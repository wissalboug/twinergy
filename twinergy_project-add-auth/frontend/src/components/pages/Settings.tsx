// src/pages/Settings.tsx
import { useState, useEffect } from 'react'
import { useSettings } from '../../context/SettingsContext'
import { useDemo } from '../../context/DemoContext'
import { useAuth } from '../../context/AuthContext'

// ── Toggle component ─────────────────────────────────────────
function Toggle({
  value,
  onChange,
}: {
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div
      onClick={() => onChange(!value)}
      style={{
        width: '40px',
        height: '22px',
        borderRadius: '11px',
        background: value ? '#38B000' : '#1a2444',
        border: `0.5px solid ${value ? '#38B00066' : '#2a3a64'}`,
        cursor: 'pointer',
        position: 'relative',
        transition: 'all 0.2s ease',
        flexShrink: 0,
      }}
    >
      <div style={{
        position: 'absolute',
        top: '3px',
        left: value ? '20px' : '3px',
        width: '16px',
        height: '16px',
        borderRadius: '50%',
        background: value ? '#fff' : '#4a6a9a',
        transition: 'left 0.2s ease',
      }} />
    </div>
  )
}

// ── Section wrapper ───────────────────────────────────────────
function Section({
  title,
  icon,
  children,
}: {
  title: string
  icon: string
  children: React.ReactNode
}) {
  return (
    <div style={{
      background: '#0D1428',
      border: '0.5px solid #1a2444',
      borderRadius: '10px',
      padding: '16px',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        fontSize: '12px',
        fontWeight: 500,
        color: '#c8d8f0',
        marginBottom: '14px',
        paddingBottom: '10px',
        borderBottom: '0.5px solid #1a2444',
      }}>
        <i className={`ti ${icon}`}
           style={{ fontSize: '16px', color: '#4d9fff' }}
           aria-hidden="true" />
        {title}
      </div>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}>
        {children}
      </div>
    </div>
  )
}

// ── Setting row ───────────────────────────────────────────────
function SettingRow({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '8px 0',
      borderBottom: '0.5px solid #1a244433',
    }}>
      <div>
        <div style={{ fontSize: '12px', color: '#c8d8f0' }}>
          {label}
        </div>
        {description && (
          <div style={{
            fontSize: '10px',
            color: '#4a6a9a',
            marginTop: '2px',
          }}>
            {description}
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

// ── Input style ───────────────────────────────────────────────
const inputStyle: React.CSSProperties = {
  background: '#0B1020',
  border: '0.5px solid #2a3a64',
  borderRadius: '6px',
  padding: '5px 10px',
  fontSize: '12px',
  color: '#c8d8f0',
  outline: 'none',
  width: '160px',
}

const selectStyle: React.CSSProperties = {
  ...inputStyle,
  cursor: 'pointer',
  appearance: 'none',
}

// ── Main component ────────────────────────────────────────────
export default function Settings() {
  const { settings, update, save, saved } = useSettings()
  const { demoEnabled, demoDate, setDemo } = useDemo()
  const { user, logout } = useAuth()

  // Demo section local state — synced from context (which fetches from backend)
  const [localDemoOn, setLocalDemoOn]   = useState(false)
  const [localDate, setLocalDate]       = useState('2025-01-15')
  const [demoApplying, setDemoApplying] = useState(false)
  const [demoApplied, setDemoApplied]   = useState(false)
  const [demoError, setDemoError]       = useState<string | null>(null)

  // BUG 1 fix: sync local toggle/date whenever context updates from API
  useEffect(() => { setLocalDemoOn(demoEnabled) }, [demoEnabled])
  useEffect(() => { if (demoDate) setLocalDate(demoDate) }, [demoDate])

  // Takes explicit `enabled` to avoid any stale-closure ambiguity
  async function applyDemoWith(enabled: boolean) {
    console.log('[Demo] applyDemoWith: enabled=', enabled, 'localDate=', localDate)
    setDemoApplying(true)
    setDemoError(null)
    try {
      await setDemo(enabled, enabled ? localDate : undefined)
      console.log('[Demo] applyDemoWith succeeded, enabled=', enabled)
      setDemoApplied(true)
      setTimeout(() => setDemoApplied(false), 2500)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'API call failed'
      console.error('[Demo] applyDemoWith error:', e)
      setDemoError(msg)
    } finally {
      setDemoApplying(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

      {/* ── Top bar ─────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <span style={{
          fontSize: '15px', fontWeight: 500, color: '#c8d8f0',
        }}>
          Settings
        </span>

        {/* Save button */}
        <button
          onClick={save}
          style={{
            background: saved ? '#38B00022' : '#0066FF22',
            border: `0.5px solid ${saved ? '#38B00066' : '#0066FF66'}`,
            borderRadius: '8px',
            padding: '7px 18px',
            fontSize: '12px',
            color: saved ? '#38B000' : '#4d9fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            transition: 'all 0.2s ease',
          }}
        >
          <i className={`ti ${saved
            ? 'ti-circle-check' : 'ti-device-floppy'}`}
             style={{ fontSize: '14px' }}
             aria-hidden="true" />
          {saved ? 'Saved!' : 'Save settings'}
        </button>
      </div>

      {/* ── Two column layout ────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '12px',
        alignItems: 'start',
      }}>

        {/* ── Left column ───────────────────────────────── */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}>

          {/* Building info */}
          <Section title="Building information" icon="ti-building">
            <SettingRow
              label="Building name"
              description="Name shown in sidebar and reports"
            >
              <input
                style={inputStyle}
                value={settings.building}
                onChange={e => update('building', e.target.value)}
              />
            </SettingRow>
            <SettingRow
              label="Location"
              description="University campus and city"
            >
              <input
                style={inputStyle}
                value={settings.location}
                onChange={e => update('location', e.target.value)}
              />
            </SettingRow>
            <SettingRow
              label="Language"
              description="Dashboard display language"
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
                <select
                  style={{ ...selectStyle, opacity: 0.45, cursor: 'not-allowed' }}
                  value={settings.language}
                  disabled
                >
                  <option value="fr">Français</option>
                  <option value="en">English</option>
                  <option value="ar">العربية</option>
                </select>
                <span style={{ fontSize: '9px', color: '#4a6a9a' }}>Coming soon</span>
              </div>
            </SettingRow>
          </Section>

          {/* Solar PV config */}
          <Section title="Solar PV system" icon="ti-sun">
            <SettingRow
              label="Installed peak power"
              description="Rooftop PV capacity (kWp)"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  style={{ ...inputStyle, width: '80px' }}
                  type="number"
                  value={settings.pvCapacity}
                  onChange={e =>
                    update('pvCapacity', Number(e.target.value))
                  }
                />
                <span style={{ fontSize: '11px', color: '#4a6a9a' }}>
                  kWp
                </span>
              </div>
            </SettingRow>
            <SettingRow
              label="System losses"
              description="Soiling + wiring + inverter (%)"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  style={{ ...inputStyle, width: '80px' }}
                  type="number"
                  value={settings.systemLosses}
                  onChange={e =>
                    update('systemLosses', Number(e.target.value))
                  }
                />
                <span style={{ fontSize: '11px', color: '#4a6a9a' }}>%</span>
              </div>
            </SettingRow>
            <SettingRow
              label="Panel tilt"
              description="Fixed mounting slope (°)"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  style={{ ...inputStyle, width: '80px' }}
                  type="number"
                  value={settings.panelTilt}
                  onChange={e =>
                    update('panelTilt', Number(e.target.value))
                  }
                />
                <span style={{ fontSize: '11px', color: '#4a6a9a' }}>°</span>
              </div>
            </SettingRow>
          </Section>

          {/* Tariff info (read-only display) */}
          <Section title="SONELGAZ Tarif 41" icon="ti-receipt">
            {[
              {
                label: 'Nuit (00h–06h, 23h)',
                value: '1.0240 DA/kWh',
                color: '#3498DB',
              },
              {
                label: 'Pleines (06h–17h, 21h–23h)',
                value: '1.9376 DA/kWh',
                color: '#F39C12',
              },
              {
                label: 'Pointe (17h–21h)',
                value: '8.7202 DA/kWh',
                color: '#E74C3C',
              },
            ].map(item => (
              <SettingRow key={item.label} label={item.label}>
                <span style={{
                  fontSize: '12px',
                  fontWeight: 500,
                  color: item.color,
                }}>
                  {item.value}
                </span>
              </SettingRow>
            ))}
            <div style={{
              fontSize: '10px',
              color: '#4a6a9a',
              paddingTop: '4px',
            }}>
              Tarif 41 — Triple tarif HTA.
              Prices are fixed and cannot be edited here.
            </div>
          </Section>
        </div>

        {/* ── Right column ──────────────────────────────── */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}>

          {/* Battery config */}
          <Section title="Battery storage (BESS)" icon="ti-battery-charging">
            <SettingRow
              label="Battery capacity"
              description="Total energy capacity"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  style={{ ...inputStyle, width: '80px' }}
                  type="number"
                  value={settings.batteryCapacity}
                  onChange={e =>
                    update('batteryCapacity', Number(e.target.value))
                  }
                />
                <span style={{ fontSize: '11px', color: '#4a6a9a' }}>kWh</span>
              </div>
            </SettingRow>
            <SettingRow
              label="Max charge/discharge power"
              description="Inverter power rating"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  style={{ ...inputStyle, width: '80px' }}
                  type="number"
                  value={settings.batteryMaxPower}
                  onChange={e =>
                    update('batteryMaxPower', Number(e.target.value))
                  }
                />
                <span style={{ fontSize: '11px', color: '#4a6a9a' }}>kW</span>
              </div>
            </SettingRow>
            <SettingRow
              label="Minimum SOC"
              description="Never discharge below this"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  style={{ ...inputStyle, width: '80px' }}
                  type="number"
                  value={settings.socMin}
                  onChange={e =>
                    update('socMin', Number(e.target.value))
                  }
                />
                <span style={{ fontSize: '11px', color: '#4a6a9a' }}>%</span>
              </div>
            </SettingRow>
            <SettingRow
              label="Maximum SOC"
              description="Never charge above this"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  style={{ ...inputStyle, width: '80px' }}
                  type="number"
                  value={settings.socMax}
                  onChange={e =>
                    update('socMax', Number(e.target.value))
                  }
                />
                <span style={{ fontSize: '11px', color: '#4a6a9a' }}>%</span>
              </div>
            </SettingRow>

            {/* Derived values display */}
            <div style={{
              padding: '8px 10px',
              background: '#0B1020',
              borderRadius: '6px',
              fontSize: '11px',
              color: '#4a6a9a',
            }}>
              Usable capacity:{' '}
              <span style={{ color: '#38B000', fontWeight: 500 }}>
                {((settings.socMax - settings.socMin) / 100
                  * settings.batteryCapacity).toFixed(1)} kWh
              </span>
              {' '}of {settings.batteryCapacity} kWh total
            </div>
          </Section>

          {/* Display preferences */}
          <Section title="Display preferences" icon="ti-palette">
            <SettingRow
              label="Show alerts panel"
              description="Energy alerts on dashboard"
            >
              <Toggle
                value={settings.showAlerts}
                onChange={v => update('showAlerts', v)}
              />
            </SettingRow>
            <SettingRow
              label="Show tariff bands"
              description="Color background by tariff period"
            >
              <Toggle
                value={settings.showTariffBands}
                onChange={v => update('showTariffBands', v)}
              />
            </SettingRow>
            <SettingRow
              label="Chart animations"
              description="Animate charts on load"
            >
              <Toggle
                value={settings.chartAnimations}
                onChange={v => update('chartAnimations', v)}
              />
            </SettingRow>
            <SettingRow
              label="Data refresh interval"
              description="How often to poll backend"
            >
              <select
                style={selectStyle}
                value={settings.refreshInterval}
                onChange={e =>
                  update('refreshInterval', Number(e.target.value))
                }
              >
                <option value={15}>15 seconds</option>
                <option value={30}>30 seconds</option>
                <option value={60}>1 minute</option>
                <option value={300}>5 minutes</option>
                <option value={900}>15 minutes</option>
              </select>
            </SettingRow>
          </Section>

          {/* About / version */}
          <Section title="About Twinergy" icon="ti-info-circle">
            {[
              { label: 'Version',    value: '1.0.0' },
              { label: 'Project',    value: 'PFE — Constantine 2' },
              { label: 'Framework',  value: 'React + Vite + Chart.js' },
              { label: 'Optimizer',  value: 'PuLP + CBC (MILP)' },
              { label: 'ML model',   value: 'LSTM (TensorFlow/Keras)' },
            ].map(item => (
              <SettingRow key={item.label} label={item.label}>
                <span style={{ fontSize: '11px', color: '#7a9ac0' }}>
                  {item.value}
                </span>
              </SettingRow>
            ))}
          </Section>
        </div>
      </div>

      {/* ── Session (full-width) ────────────────────────── */}
      <div style={{
        background:   '#0D1428',
        border:       '0.5px solid #1a2444',
        borderRadius: '10px',
        padding:      '14px 16px',
        display:      'flex',
        alignItems:   'center',
        justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <i className="ti ti-user-circle"
             style={{ fontSize: '16px', color: '#4d9fff' }}
             aria-hidden="true" />
          <div>
            <div style={{ fontSize: '12px', color: '#c8d8f0', fontWeight: 500 }}>
              Signed in as <span style={{ color: '#4d9fff' }}>{user?.username ?? '…'}</span>
            </div>
            <div style={{ fontSize: '10px', color: '#4a6a9a', marginTop: '2px' }}>
              JWT session · 8-hour expiry
            </div>
          </div>
        </div>
        <button
          onClick={logout}
          style={{
            background:   '#E74C3C11',
            border:       '0.5px solid #E74C3C44',
            borderRadius: '8px',
            padding:      '7px 16px',
            fontSize:     '12px',
            color:        '#E74C3C',
            cursor:       'pointer',
            display:      'flex',
            alignItems:   'center',
            gap:          '6px',
            transition:   'all 0.2s ease',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = '#E74C3C22' }}
          onMouseLeave={e => { e.currentTarget.style.background = '#E74C3C11' }}
        >
          <i className="ti ti-logout" style={{ fontSize: '13px' }} aria-hidden="true" />
          Sign out
        </button>
      </div>

      {/* ── Demo Mode (full-width) ───────────────────────── */}
      <div style={{
        background: localDemoOn ? '#F39C1208' : '#0D1428',
        border: `0.5px solid ${localDemoOn ? '#F39C1244' : '#1a2444'}`,
        borderRadius: '10px',
        padding: '16px',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '14px',
          paddingBottom: '10px',
          borderBottom: `0.5px solid ${localDemoOn ? '#F39C1233' : '#1a2444'}`,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="ti ti-player-play"
               style={{ fontSize: '16px', color: localDemoOn ? '#F39C12' : '#4d9fff' }}
               aria-hidden="true" />
            <span style={{ fontSize: '12px', fontWeight: 500, color: '#c8d8f0' }}>
              Demo Mode
            </span>
          </div>
          <Toggle
            value={localDemoOn}
            onChange={(v: boolean) => {
              console.log('[Demo] Toggle changed to:', v, '(demoEnabled was:', demoEnabled, ')')
              setLocalDemoOn(v)
              // If turning OFF while demo is actually active → disable immediately
              // This is the primary disable path; the button below is for date changes
              if (!v && demoEnabled) {
                void applyDemoWith(false)
              }
            }}
          />
        </div>

        {/* Body */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '11px', color: '#4a6a9a', lineHeight: 1.5 }}>
            Simulates a specific past date so the dashboard shows occupied-day data
            during the thesis defense, regardless of the real current date.
          </div>

          {localDemoOn && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 0',
              borderBottom: '0.5px solid #F39C1220',
            }}>
              <div>
                <div style={{ fontSize: '12px', color: '#c8d8f0' }}>Simulated date</div>
                <div style={{ fontSize: '10px', color: '#4a6a9a', marginTop: '2px' }}>
                  Jan 15, 2025 is a cold occupied Wednesday (recommended)
                </div>
              </div>
              <input
                type="date"
                value={localDate}
                onChange={e => setLocalDate(e.target.value)}
                style={{
                  background: '#0B1020',
                  border: '0.5px solid #F39C1244',
                  borderRadius: '6px',
                  padding: '5px 10px',
                  fontSize: '12px',
                  color: '#c8d8f0',
                  outline: 'none',
                  colorScheme: 'dark',
                }}
              />
            </div>
          )}

          {demoError && (
            <div style={{
              padding: '8px 10px',
              background: '#E74C3C11',
              border: '0.5px solid #E74C3C44',
              borderRadius: '6px',
              fontSize: '11px',
              color: '#E74C3C',
            }}>
              {demoError}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={() => {
                console.log('[Demo] Button clicked, localDemoOn=', localDemoOn)
                void applyDemoWith(localDemoOn)
              }}
              disabled={demoApplying}
              style={{
                background: demoApplied
                  ? '#38B00022'
                  : localDemoOn ? '#F39C1222' : '#0066FF22',
                border: `0.5px solid ${demoApplied
                  ? '#38B00066'
                  : localDemoOn ? '#F39C1266' : '#0066FF66'}`,
                borderRadius: '8px',
                padding: '7px 18px',
                fontSize: '12px',
                color: demoApplied ? '#38B000' : localDemoOn ? '#F39C12' : '#4d9fff',
                cursor: demoApplying ? 'wait' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                opacity: demoApplying ? 0.7 : 1,
              }}
            >
              <i
                className={`ti ${demoApplied ? 'ti-circle-check' : 'ti-player-play'}`}
                style={{ fontSize: '13px' }}
                aria-hidden="true"
              />
              {demoApplied ? 'Applied!' : localDemoOn ? 'Apply Demo Mode' : 'Disable Demo Mode'}
            </button>
          </div>
        </div>
      </div>

    </div>
  )
}
