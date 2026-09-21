'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})

  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    // Client-side validation before hitting Supabase
    const errs: { email?: string; password?: string } = {}
    if (!email.trim()) errs.email = 'Email is required.'
    if (!password) errs.password = 'Password is required.'
    if (Object.keys(errs).length > 0) { setFieldErrors(errs); return }
    setFieldErrors({})
    setLoading(true)
    setError(null)

    const cleanEmail = email.trim().toLowerCase()
    console.log(`[Supabase Auth] Attempting sign-in with password for: ${cleanEmail}`)

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    })

    if (signInError) {
      console.error(`[Supabase Auth] Password sign-in failed:`, signInError.message)
      setError(signInError.message)
      setLoading(false)
      return
    }

    if (data.user) {
      const userEmail = (data.user.email || cleanEmail).toLowerCase()
      console.log(`[Supabase Auth] User authenticated successfully: ID=${data.user.id}, Email=${userEmail}. Navigating to dashboard...`)
      router.replace('/dashboard')
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-split-wrapper">
        {/* Left Branding Panel */}
        <div className="auth-panel-brand">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 32 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  background: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 18,
                }}
              >
                🎓
              </div>
              <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                College ERP
              </span>
            </div>
            <h2 style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.3, marginBottom: 12, color: '#ffffff' }}>
              Academic & Institutional Management Portal
            </h2>
            <p style={{ fontSize: 14, color: '#94a3b8', lineHeight: 1.6, maxWidth: 360 }}>
              Unified cloud platform for student admissions, fee processing, academic records, hostel management, and payroll.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, margin: '32px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, color: '#cbd5e1' }}>
              <span style={{ color: '#38bdf8' }}>✓</span> Real-Time Attendance & Timetable
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, color: '#cbd5e1' }}>
              <span style={{ color: '#38bdf8' }}>✓</span> Fee Collection & Invoice Generation
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, color: '#cbd5e1' }}>
              <span style={{ color: '#38bdf8' }}>✓</span> Examination Records & Grading
            </div>
          </div>

          <div style={{ fontSize: 12, color: '#64748b' }}>
            College ERP Cloud • Enterprise v2.4
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="auth-panel-form">
          <div style={{ maxWidth: 380, width: '100%', margin: '0 auto' }}>
            <h1 className="auth-heading">Sign In</h1>
            <p className="auth-sub">Enter your credentials to access your account.</p>

            {error && <div className="auth-error">{error}</div>}

            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label className="form-label" htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  className="form-input"
                  value={email}
                  onChange={e => { setEmail(e.target.value); setFieldErrors(fe => ({ ...fe, email: undefined })) }}
                  placeholder="name@college.edu"
                  autoComplete="email"
                />
                {fieldErrors.email && <span className="form-error">{fieldErrors.email}</span>}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="password">Password</label>
                <input
                  id="password"
                  type="password"
                  className="form-input"
                  value={password}
                  onChange={e => { setPassword(e.target.value); setFieldErrors(fe => ({ ...fe, password: undefined })) }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                {fieldErrors.password && <span className="form-error">{fieldErrors.password}</span>}
              </div>

              <button
                id="login-submit"
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', padding: '11px', marginTop: 10 }}
                disabled={loading}
              >
                {loading ? 'Signing in…' : 'Sign in to portal'}
              </button>
            </form>

            <div style={{ marginTop: 28, padding: '12px 14px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, color: '#64748b', textAlign: 'center', lineHeight: 1.5 }}>
              Accounts are provisioned by your IT administrator.<br />
              Forgot your credentials? Contact college IT support.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
