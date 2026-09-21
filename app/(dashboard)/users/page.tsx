'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Role } from '@/lib/types/database.types'

interface UserRow {
  id: string
  role: Role
  email: string | null
  is_active: boolean | null
  created_at: string
  student_id: string | null
  faculty_id: string | null
}

interface CreatedCredentials {
  email: string
  password: string
  role: Role
}

interface FormErrors { email?: string; password?: string }

const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'IT Administrator',
  principal: 'Principal',
  faculty: 'Faculty',
  student: 'Student',
}

const ROLE_BADGE: Record<Role, string> = {
  super_admin: 'badge-danger',
  principal: 'badge-success',
  faculty: 'badge-info',
  student: 'badge-neutral',
}

const CREATABLE_ROLES: Record<string, Role[]> = {
  super_admin: ['principal', 'faculty', 'student'],
  principal: ['faculty', 'student'],
}

export default function UsersPage() {
  const { role } = useUser()
  const supabase = createClient()

  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<{ email: string; password: string; role: Role; name: string }>({
    email: '', password: '', role: 'student', name: '',
  })
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [credentials, setCredentials] = useState<CreatedCredentials | null>(null)
  const [copied, setCopied] = useState(false)

  // Edit role modal
  const [showEditRole, setShowEditRole] = useState(false)
  const [editingUser, setEditingUser] = useState<UserRow | null>(null)
  const [newRole, setNewRole] = useState<Role>('student')
  const [editRoleSaving, setEditRoleSaving] = useState(false)

  useEffect(() => {
    if (role !== 'super_admin' && role !== 'principal') return
    loadData()
  }, [role])

  async function loadData() {
    setLoading(true)
    const { data } = await supabase
      .from('profiles')
      .select('id, role, email, is_active, student_id, faculty_id, created_at')
      .order('created_at', { ascending: false })

    setUsers((data ?? []) as UserRow[])
    setLoading(false)
  }

  function openCreate() {
    const allowed = CREATABLE_ROLES[role as string] ?? []
    setForm({ email: '', password: '', role: allowed[0] ?? 'student', name: '' })
    setFormErrors({})
    setError(null)
    setShowModal(true)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errs.email = 'A valid email address is required.'
    }
    if (form.password.length < 8) errs.password = 'Password must be at least 8 characters.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleCreate() {
    if (!validate()) return
    setSaving(true)
    setError(null)

    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { role: form.role, name: form.name } },
    })

    if (signUpErr) { setError(signUpErr.message); setSaving(false); return }

    if (data.user) {
      await supabase.from('profiles').upsert({
        id: data.user.id,
        role: form.role,
        email: form.email,
      })
      setCredentials({ email: form.email, password: form.password, role: form.role })
      setShowModal(false)
      loadData()
    }
    setSaving(false)
  }

  async function handleDeactivate(u: UserRow) {
    const label = u.email ?? u.id.slice(0, 8) + '…'
    const action = u.is_active === false ? 'Reactivate' : 'Deactivate'
    if (!confirm(`${action} account for ${label}?`)) return
    await supabase.from('profiles').update({ is_active: u.is_active !== false ? false : true }).eq('id', u.id)
    loadData()
  }

  async function handleSaveRole() {
    if (!editingUser) return
    setEditRoleSaving(true)
    await supabase.from('profiles').update({ role: newRole }).eq('id', editingUser.id)
    setShowEditRole(false)
    setEditingUser(null)
    loadData()
    setEditRoleSaving(false)
  }

  function handleCopy() {
    if (!credentials) return
    const text = `Role: ${ROLE_LABELS[credentials.role]}\nEmail: ${credentials.email}\nPassword: ${credentials.password}`
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    })
  }

  if (role && role !== 'super_admin' && role !== 'principal') {
    return (
      <>
        <PageHeader title="Users" subtitle="Access restricted" icon="🔒" accent="slate" />
        <div className="panel"><div className="empty-state">This administrative section is only accessible to the IT Administrator or Principal.</div></div>
      </>
    )
  }

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading system user accounts…</span>
      </div>
    )
  }

  const creatableRoles: Role[] = CREATABLE_ROLES[role as string] ?? []

  return (
    <>
      <PageHeader
        title="User Accounts & Access"
        subtitle={role === 'super_admin' ? 'Manage institutional user provisioning, role assignments, and authentication accounts' : 'Manage student and faculty authentication accounts'}
        icon="👥"
        accent="slate"
        action={
          <button id="user-new" className="btn btn-primary" onClick={openCreate}>
            <span>+</span> Provision New User
          </button>
        }
      />

      <div className="panel">
        <div className="table-wrapper">
          {users.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">👥</div>
              <div className="empty-state-title">No user accounts found</div>
              <div className="empty-state-desc">Provision your first user account using the button above.</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>User Identity & Email</th>
                  <th>System Role</th>
                  <th>Account Status</th>
                  <th>Created Date</th>
                  <th>Linked Identity</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} style={{ opacity: u.is_active === false ? 0.55 : 1 }}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{u.email ?? <span className="text-muted text-xs">—</span>}</div>
                      <div className="text-xs text-muted tabular-nums" style={{ fontFamily: 'monospace' }}>UUID: {u.id.slice(0, 12)}…</div>
                    </td>
                    <td>
                      <span className={`badge ${ROLE_BADGE[u.role] || 'badge-neutral'}`}>
                        {ROLE_LABELS[u.role] || u.role}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${u.is_active === false ? 'badge-danger' : 'badge-success'}`}>
                        {u.is_active === false ? 'Suspended / Inactive' : 'Active'}
                      </span>
                    </td>
                    <td className="text-sm text-muted tabular-nums">{u.created_at?.slice(0, 10)}</td>
                    <td className="text-xs text-muted">
                      {u.student_id ? `Student Record: ${u.student_id.slice(0, 8)}…` : u.faculty_id ? `Faculty Record: ${u.faculty_id.slice(0, 8)}…` : '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {role === 'super_admin' && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => { setEditingUser(u); setNewRole(u.role); setShowEditRole(true) }}
                          >
                            Edit Role
                          </button>
                        )}
                        <button
                          className={`btn btn-sm ${u.is_active === false ? 'btn-secondary' : 'btn-danger'}`}
                          onClick={() => handleDeactivate(u)}
                        >
                          {u.is_active === false ? 'Reactivate' : 'Deactivate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create account modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Provision User Account</h2>
                <p className="card-subtitle">Generate login credentials and set authorization access tier</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input className="form-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Dr. Priya Sharma" />
            </div>
            <div className="form-group">
              <label className="form-label">Institutional Email <span className="req">*</span></label>
              <input
                type="email"
                className="form-input"
                value={form.email}
                onChange={e => { setForm(f => ({ ...f, email: e.target.value })); setFormErrors(fe => ({ ...fe, email: undefined })) }}
                placeholder="user@college.edu"
              />
              {formErrors.email && <span className="form-error">{formErrors.email}</span>}
            </div>
            <div className="form-group">
              <label className="form-label">Initial Password <span className="req">*</span></label>
              <input
                type="text"
                className="form-input"
                value={form.password}
                onChange={e => { setForm(f => ({ ...f, password: e.target.value })); setFormErrors(fe => ({ ...fe, password: undefined })) }}
                placeholder="Minimum 8 characters"
              />
              {formErrors.password && <span className="form-error">{formErrors.password}</span>}
              <p className="form-hint">Shown in plain text so you can securely copy it and hand over to the user.</p>
            </div>
            <div className="form-group">
              <label className="form-label">Access Role <span className="req">*</span></label>
              <select className="form-select" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value as Role }))}>
                {creatableRoles.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="user-save" className="btn btn-primary" onClick={handleCreate} disabled={saving}>
                {saving ? 'Creating…' : 'Create User Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit role modal (super_admin only) */}
      {showEditRole && editingUser && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowEditRole(false) }}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Modify User Role</h2>
                <p className="card-subtitle">{editingUser.email ?? editingUser.id.slice(0, 12) + '…'}</p>
              </div>
              <button className="modal-close" onClick={() => setShowEditRole(false)}>✕</button>
            </div>
            <div className="form-group">
              <label className="form-label">Assigned Role</label>
              <select className="form-select" value={newRole} onChange={e => setNewRole(e.target.value as Role)}>
                {(['principal', 'faculty', 'student'] as Role[]).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowEditRole(false)}>Cancel</button>
              <button id="user-role-save" className="btn btn-primary" onClick={handleSaveRole} disabled={editRoleSaving}>
                {editRoleSaving ? 'Saving…' : 'Save Role Assignment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credentials card */}
      {credentials && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">🎉 User Account Created</h2>
                <p className="card-subtitle">Account provisioned successfully</p>
              </div>
            </div>
            <div style={{ background: 'var(--warning-bg)', border: '1px solid var(--warning-ring)', borderRadius: 'var(--radius)', padding: '12px 16px', marginBottom: 20, fontSize: '13.5px', color: 'var(--warning-text)', fontWeight: 500 }}>
              ⚠️ <strong>Save these credentials now.</strong> The temporary password will not be shown again.
            </div>
            <div style={{ background: 'var(--slate-50)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius)', padding: '16px 20px', marginBottom: 24, fontFamily: 'monospace', fontSize: '13.5px', lineHeight: 2.2 }}>
              <div><span style={{ color: 'var(--slate-500)' }}>Role:&nbsp;&nbsp;&nbsp;&nbsp;</span> <strong>{ROLE_LABELS[credentials.role]}</strong></div>
              <div><span style={{ color: 'var(--slate-500)' }}>Email:&nbsp;&nbsp;&nbsp;</span> <strong>{credentials.email}</strong></div>
              <div><span style={{ color: 'var(--slate-500)' }}>Password:</span> <strong style={{ color: 'var(--primary)' }}>{credentials.password}</strong></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={handleCopy} style={{ minWidth: 140 }}>
                {copied ? '✓ Copied!' : '📋 Copy Credentials'}
              </button>
              <button id="cred-done" className="btn btn-primary" onClick={() => { setCredentials(null); setCopied(false) }}>
                Done — Saved
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
