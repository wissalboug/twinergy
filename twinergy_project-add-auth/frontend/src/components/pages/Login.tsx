// src/components/pages/Login.tsx
import { useState, type FormEvent } from 'react'
import { useAuth } from '../../context/AuthContext'

export default function Login() {
  const { login } = useAuth()

  const [username,    setUsername]    = useState('')
  const [password,    setPassword]    = useState('')
  const [error,       setError]       = useState<string | null>(null)
  const [submitting,  setSubmitting]  = useState(false)
  const [showPass,    setShowPass]    = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!username.trim() || !password) return
    setSubmitting(true)
    setError(null)
    try {
      await login(username.trim(), password)
      // AuthContext sets the token → App re-renders and shows the dashboard
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{
      display:         'flex',
      alignItems:      'center',
      justifyContent:  'center',
      height:          '100vh',
      background:      '#0B1020',
      fontFamily:      'inherit',
    }}>

      {/* Card */}
      <div style={{
        width:        '360px',
        background:   '#0D1428',
        border:       '0.5px solid #1a2444',
        borderRadius: '14px',
        padding:      '32px 28px',
        display:      'flex',
        flexDirection:'column',
        gap:          '22px',
      }}>

        {/* Logo / title */}
        <div style={{ textAlign: 'center' }}>
          <div style={{
            display:        'inline-flex',
            alignItems:     'center',
            justifyContent: 'center',
            width:          '48px',
            height:         '48px',
            borderRadius:   '12px',
            background:     '#0066FF18',
            border:         '0.5px solid #0066FF44',
            marginBottom:   '14px',
          }}>
            <i className="ti ti-bolt" style={{ fontSize: '24px', color: '#4d9fff' }} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '18px', fontWeight: 600, color: '#c8d8f0' }}>
            Twinergy
          </div>
          <div style={{ fontSize: '11px', color: '#4a6a9a', marginTop: '4px' }}>
            Energy Digital Twin — Constantine 2
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

          {/* Username */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <label style={{ fontSize: '11px', color: '#7a9ac0', fontWeight: 500 }}>
              Username
            </label>
            <div style={{ position: 'relative' }}>
              <i className="ti ti-user" style={{
                position: 'absolute', left: '10px', top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '14px', color: '#4a6a9a', pointerEvents: 'none',
              }} aria-hidden="true" />
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                style={{
                  width:        '100%',
                  boxSizing:    'border-box',
                  background:   '#0B1020',
                  border:       '0.5px solid #2a3a64',
                  borderRadius: '8px',
                  padding:      '9px 12px 9px 32px',
                  fontSize:     '13px',
                  color:        '#c8d8f0',
                  outline:      'none',
                }}
                onFocus={e => { e.currentTarget.style.borderColor = '#4d9fff66' }}
                onBlur={e  => { e.currentTarget.style.borderColor = '#2a3a64' }}
              />
            </div>
          </div>

          {/* Password */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <label style={{ fontSize: '11px', color: '#7a9ac0', fontWeight: 500 }}>
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <i className="ti ti-lock" style={{
                position: 'absolute', left: '10px', top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '14px', color: '#4a6a9a', pointerEvents: 'none',
              }} aria-hidden="true" />
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                style={{
                  width:        '100%',
                  boxSizing:    'border-box',
                  background:   '#0B1020',
                  border:       '0.5px solid #2a3a64',
                  borderRadius: '8px',
                  padding:      '9px 36px 9px 32px',
                  fontSize:     '13px',
                  color:        '#c8d8f0',
                  outline:      'none',
                }}
                onFocus={e => { e.currentTarget.style.borderColor = '#4d9fff66' }}
                onBlur={e  => { e.currentTarget.style.borderColor = '#2a3a64' }}
              />
              <button
                type="button"
                onClick={() => setShowPass(v => !v)}
                tabIndex={-1}
                style={{
                  position:   'absolute', right: '10px', top: '50%',
                  transform:  'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  padding:    '0', color: '#4a6a9a', lineHeight: 1,
                }}
              >
                <i className={`ti ${showPass ? 'ti-eye-off' : 'ti-eye'}`}
                   style={{ fontSize: '14px' }} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div style={{
              padding:      '8px 12px',
              background:   '#E74C3C11',
              border:       '0.5px solid #E74C3C44',
              borderRadius: '8px',
              fontSize:     '12px',
              color:        '#E74C3C',
              display:      'flex',
              alignItems:   'center',
              gap:          '6px',
            }}>
              <i className="ti ti-alert-circle" style={{ fontSize: '14px', flexShrink: 0 }} aria-hidden="true" />
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting || !username.trim() || !password}
            style={{
              width:         '100%',
              padding:       '10px',
              background:    submitting ? '#0066FF11' : '#0066FF22',
              border:        '0.5px solid #0066FF66',
              borderRadius:  '8px',
              fontSize:      '13px',
              fontWeight:    500,
              color:         submitting ? '#4a6a9a' : '#4d9fff',
              cursor:        (submitting || !username.trim() || !password) ? 'not-allowed' : 'pointer',
              display:       'flex',
              alignItems:    'center',
              justifyContent:'center',
              gap:           '6px',
              opacity:       (submitting || !username.trim() || !password) ? 0.6 : 1,
              transition:    'all 0.2s ease',
            }}
          >
            <i className={`ti ${submitting ? 'ti-loader-2' : 'ti-login'}`}
               style={{ fontSize: '15px' }} aria-hidden="true" />
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {/* Footer note */}
        <div style={{ textAlign: 'center', fontSize: '10px', color: '#2a3a64' }}>
          Single-user system — contact your administrator for access
        </div>
      </div>
    </div>
  )
}
