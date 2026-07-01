// src/context/SettingsContext.tsx
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from 'react'

// ── Settings shape ────────────────────────────────────────────
export interface Settings {
  building:        string
  location:        string
  language:        'fr' | 'en' | 'ar'
  pvCapacity:      number
  batteryCapacity: number
  batteryMaxPower: number
  socMin:          number
  socMax:          number
  systemLosses:    number
  panelTilt:       number
  refreshInterval: number
  showAlerts:      boolean
  showTariffBands: boolean
  chartAnimations: boolean
}

const STORAGE_KEY = 'twinergy_settings'

export const DEFAULTS: Settings = {
  building:        'Amphitheater',
  location:        'Constantine 2 — Ali Menjeli',
  language:        'fr',
  pvCapacity:      20,
  batteryCapacity: 50,
  batteryMaxPower: 10,
  socMin:          10,
  socMax:          90,
  systemLosses:    14,
  panelTilt:       35,
  refreshInterval: 15,
  showAlerts:      true,
  showTariffBands: true,
  chartAnimations: true,
}

function loadFromStorage(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS
    const saved = JSON.parse(raw) as Partial<Settings>
    // Migration: 60s was the old default; reset to 15s for all existing users
    if (saved.refreshInterval === 60) {
      saved.refreshInterval = 15
    }
    return { ...DEFAULTS, ...saved }
  } catch {
    return DEFAULTS
  }
}

// ── Context shape ─────────────────────────────────────────────
interface SettingsCtx {
  settings: Settings
  update:   <K extends keyof Settings>(key: K, value: Settings[K]) => void
  save:     () => void
  saved:    boolean
}

const Ctx = createContext<SettingsCtx | null>(null)

// ── Provider ──────────────────────────────────────────────────
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(loadFromStorage)
  const [saved, setSaved]       = useState(false)
  const isFirstRender           = useRef(true)

  // Auto-persist on every change (skip initial load to avoid redundant write)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings(prev => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  return (
    <Ctx.Provider value={{ settings, update, save, saved }}>
      {children}
    </Ctx.Provider>
  )
}

// ── Hook ──────────────────────────────────────────────────────
export function useSettings(): SettingsCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
