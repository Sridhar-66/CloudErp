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

const ROLE_CLASS: Record<Role, string> = {
  super_admin: 'status-red',
  principal: 'status-green',
  faculty: 'status-brass',
  student: 'status-muted',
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
        <PageHeader title="Users" subtitle="Access restricted" />
        <div className="panel"><div className="empty-state">This section is only accessible to the IT Administrator or Principal.</div></div>
      </>
    )
  }

  if (loading) return <div className="loading">Loading users…</div>

  const creatableRoles: Role[] = CREATABLE_ROLES[role as string] ?? []

  return (
    <>
      <PageHeader
        title="User Management"
        subtitle={role === 'super_admin' ? 'Create and manage accounts — Principal, Faculty, and Students' : 'Create and manage Faculty and Student accounts'}
        action={
          <button id="user-new" className="btn btn-primary" onClick={openCreate}>Create account</button>
        }
      />

      <div className="panel">
        <div className="table-wrapper">
          {users.length === 0 ? (
            <div className="empty-state">No user accounts found. Create the first account above.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Entity link</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} style={{ opacity: u.is_active === false ? 0.5 : 1 }}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{u.email ?? <span className="text-muted text-xs">—</span>}</div>
                      <div className="text-xs text-muted" style={{ fontFamily: 'monospace' }}>{u.id.slice(0, 12)}…</div>
                    </td>
                    <td><span className={`status ${ROLE_CLASS[u.role]}`}>{ROLE_LABELS[u.role]}</span></td>
                    <td>
                      <span className={`status ${u.is_active === false ? 'status-red' : 'status-green'}`}>
                        {u.is_active === false ? 'Inactive' : 'Active'}
                      </span>
                    </td>
                    <td className="text-sm text-muted">{u.created_at?.slice(0, 10)}</td>
                    <td className="text-xs text-muted">
                      {u.student_id ? `Student: ${u.student_id.slice(0, 8)}…` : u.faculty_id ? `Faculty: ${u.faculty_id.slice(0, 8)}…` : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 8 }}>
                        {role === 'super_admin' && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => { setEditingUser(u); setNewRole(u.role); setShowEditRole(true) }}
                          >
                            Edit role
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
              <h2 className="modal-title">Create user account</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <p className="text-sm text-muted" style={{ marginBottom: 20 }}>
              Provision a new account. The credentials will be shown once after creation — save them immediately.
            </p>
            <div className="form-group">
              <label className="form-label">Full name</label>
              <input className="form-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Dr. Priya Sharma" />
            </div>
            <div className="form-group">
              <label className="form-label">College email *</label>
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
              <label className="form-label">Temporary password *</label>
              <input
                type="text"
                className="form-input"
                value={form.password}
                onChange={e => { setForm(f => ({ ...f, password: e.target.value })); setFormErrors(fe => ({ ...fe, password: undefined })) }}
                placeholder="Min. 8 characters"
              />
              {formErrors.password && <span className="form-error">{formErrors.password}</span>}
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>Shown in plain text so you can copy and hand it over.</p>
            </div>
            <div className="form-group">
              <label className="form-label">Role *</label>
              <select className="form-select" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value as Role }))}>
                {creatableRoles.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="user-save" className="btn btn-primary" onClick={handleCreate} disabled={saving}>
                {saving ? 'Creating…' : 'Create account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit role modal (super_admin only) */}
      {showEditRole && editingUser && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowEditRole(false) }}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 className="modal-title">Edit role</h2>
              <button className="modal-close" onClick={() => setShowEditRole(false)}>×</button>
            </div>
            <p className="text-sm text-muted" style={{ marginBottom: 16 }}>
              Changing the role of <strong>{editingUser.email ?? editingUser.id.slice(0, 12) + '…'}</strong>
            </p>
            <div className="form-group">
              <label className="form-label">New role</label>
              <select className="form-select" value={newRole} onChange={e => setNewRole(e.target.value as Role)}>
                {(['principal', 'faculty', 'student'] as Role[]).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowEditRole(false)}>Cancel</button>
              <button id="user-role-save" className="btn btn-primary" onClick={handleSaveRole} disabled={editRoleSaving}>
                {editRoleSaving ? 'Saving…' : 'Save role'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Credentials card */}
      {credentials && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h2 className="modal-title">✅ Account created</h2>
            </div>
            <div style={{ background: 'rgba(255,193,7,0.08)', border: '1px solid #f0b429', borderRadius: 'var(--radius)', padding: '10px 14px', marginBottom: 20, fontSize: 'var(--text-sm)', color: '#b8860b' }}>
              ⚠️ <strong>Save these credentials now.</strong> The password will not be shown again.
            </div>
            <div style={{ background: 'var(--stone)', border: '1px solid var(--line)', borderRadius: 'var(--radius)', padding: '16px 20px', marginBottom: 24, fontFamily: 'monospace', fontSize: 'var(--text-sm)', lineHeight: 2 }}>
              <div><span style={{ opacity: 0.55 }}>Role&nbsp;&nbsp;&nbsp;&nbsp;</span> {ROLE_LABELS[credentials.role]}</div>
              <div><span style={{ opacity: 0.55 }}>Email&nbsp;&nbsp;&nbsp;</span> {credentials.email}</div>
              <div><span style={{ opacity: 0.55 }}>Password </span> {credentials.password}</div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={handleCopy} style={{ minWidth: 130 }}>
                {copied ? '✓ Copied!' : 'Copy credentials'}
              </button>
              <button id="cred-done" className="btn btn-primary" onClick={() => { setCredentials(null); setCopied(false) }}>
                Done — I've saved them
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
