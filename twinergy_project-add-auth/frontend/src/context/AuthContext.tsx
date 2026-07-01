// src/context/AuthContext.tsx
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react'

const BASE_URL  = 'http://localhost:8000'
const TOKEN_KEY = 'twinergy_token'

// ── Types ─────────────────────────────────────────────────────────────────────
interface User {
  id:       number
  username: string
}

interface AuthCtx {
  token:   string | null
  user:    User   | null
  loading: boolean            // true while verifying token on startup
  login:   (username: string, password: string) => Promise<void>
  logout:  () => void
}

// ── Context ───────────────────────────────────────────────────────────────────
const Ctx = createContext<AuthCtx | null>(null)

// ── Provider ──────────────────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: ReactNode }) {
  const [token,   setToken]   = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))
  const [user,    setUser]    = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // ── Clear state helper (used by logout and 401 handler) ───────────────────
  const clearAuth = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setUser(null)
  }, [])

  // Expose clearAuth so api.ts can trigger a logout on 401 without importing
  // React hooks (which can't be used outside components).
  useEffect(() => {
    ;(window as any).__twinergyLogout = clearAuth
  }, [clearAuth])

  // ── Verify stored token on startup ────────────────────────────────────────
  // If the token is expired or the backend restarted, /auth/me returns 401
  // and we silently clear the stored token — the user sees the Login page.
  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY)
    if (!stored) {
      setLoading(false)
      return
    }
    fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${stored}` },
    })
      .then(res => {
        if (!res.ok) throw new Error('Token invalid')
        return res.json() as Promise<User>
      })
      .then(u => {
        setUser(u)
        setToken(stored)
      })
      .catch(() => {
        // Token is stale — clear it silently
        localStorage.removeItem(TOKEN_KEY)
        setToken(null)
      })
      .finally(() => setLoading(false))
  }, [])  // runs once on mount only

  // ── Login ─────────────────────────────────────────────────────────────────
  async function login(username: string, password: string): Promise<void> {
    // FastAPI's OAuth2PasswordRequestForm expects form-encoded data, not JSON.
    const body = new URLSearchParams({ username, password })

    const res = await fetch(`${BASE_URL}/auth/login`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    body.toString(),
    })

    if (!res.ok) {
      // FastAPI returns {"detail": "Incorrect username or password"}
      const err = await res.json().catch(() => ({ detail: 'Login failed' }))
      throw new Error((err as { detail?: string }).detail ?? 'Login failed')
    }

    const data = (await res.json()) as { access_token: string }
    localStorage.setItem(TOKEN_KEY, data.access_token)
    setToken(data.access_token)

    // Fetch the user profile to populate the user state
    const meRes = await fetch(`${BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${data.access_token}` },
    })
    if (meRes.ok) {
      setUser((await meRes.json()) as User)
    }
  }

  // ── Logout ────────────────────────────────────────────────────────────────
  function logout(): void {
    clearAuth()
  }

  return (
    <Ctx.Provider value={{ token, user, loading, login, logout }}>
      {children}
    </Ctx.Provider>
  )
}

// ── Hook ──────────────────────────────────────────────────────────────────────
export function useAuth(): AuthCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
