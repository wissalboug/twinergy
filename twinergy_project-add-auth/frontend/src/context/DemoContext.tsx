// src/context/DemoContext.tsx
import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'
import { getDemoStatus, setDemoMode } from '../services/api'
import type { DemoStatus } from '../services/api'

interface DemoCtx {
  demoEnabled: boolean
  demoDate:    string | null
  setDemo:     (enabled: boolean, date?: string) => Promise<void>
}

const Ctx = createContext<DemoCtx | null>(null)

export function DemoProvider({ children }: { children: ReactNode }) {
  const [demoEnabled, setDemoEnabled] = useState(false)
  const [demoDate, setDemoDate]       = useState<string | null>(null)

  useEffect(() => {
    getDemoStatus()
      .then((s: DemoStatus) => {
        console.log('[Demo] initial status from backend:', s)
        setDemoEnabled(s.enabled)
        setDemoDate(s.date)
      })
      .catch((e: unknown) => {
        console.error('[Demo] failed to fetch initial status:', e)
      })
  }, [])

  async function setDemo(enabled: boolean, date?: string): Promise<void> {
    console.log('[Demo] setDemo called: enabled=', enabled, 'date=', date)
    const res = await setDemoMode(enabled, date)
    console.log('[Demo] POST response: demo_mode=', res.demo_mode, 'date=', res.date)
    if (res.demo_mode !== enabled) {
      console.warn('[Demo] Mismatch! sent enabled=', enabled, 'got demo_mode=', res.demo_mode)
    }
    // Apply POST response immediately for fast UI update
    setDemoEnabled(res.demo_mode)
    setDemoDate(res.demo_mode ? res.date : null)
    // Verify with GET — authoritative source; corrects any POST anomaly
    try {
      const status = await getDemoStatus()
      console.log('[Demo] GET /api/demo/status after set:', status)
      setDemoEnabled(status.enabled)
      setDemoDate(status.enabled ? status.date : null)
    } catch (e: unknown) {
      console.error('[Demo] GET status after set failed:', e)
    }
  }

  return (
    <Ctx.Provider value={{ demoEnabled, demoDate, setDemo }}>
      {children}
    </Ctx.Provider>
  )
}

export function useDemo(): DemoCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useDemo must be used within DemoProvider')
  return ctx
}
