'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Notice, Department, Section } from '@/lib/types/database.types'

interface FormErrors { title?: string; body?: string }

export default function NoticesPage() {
  const { role, profile, user } = useUser()
  const supabase = createClient()

  const [notices, setNotices] = useState<Notice[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [sections, setSections] = useState<Section[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Notice | null>(null)
  const [form, setForm] = useState<Partial<Notice>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [showExpired, setShowExpired] = useState(false)

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    const [noticeRes, deptRes, secRes] = await Promise.all([
      supabase.from('notices').select('*').order('post_date', { ascending: false }),
      supabase.from('departments').select('id, name'),
      supabase.from('sections').select('id, name, academic_year'),
    ])
    setNotices((noticeRes.data ?? []) as Notice[])
    setDepartments((deptRes.data ?? []) as Department[])
    setSections((secRes.data ?? []) as Section[])
    setLoading(false)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.title?.trim()) errs.title = 'Title is required.'
    if (!form.body?.trim()) errs.body = 'Body is required.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!user) return
    if (!validate()) return
    setSaving(true)
    setError(null)
    const payload = {
      title: form.title,
      body: form.body,
      posted_by: user.id,
      poster_role: role,
      target_audience: form.target_audience ?? 'all',
      target_id: form.target_audience === 'all' ? null : (form.target_id || null),
      post_date: new Date().toISOString().slice(0, 10),
      expiry_date: form.expiry_date || null,
    }
    const res = editing
      ? await supabase.from('notices').update(payload).eq('id', editing.id)
      : await supabase.from('notices').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDelete(n: Notice) {
    if (!confirm(`Delete notice "${n.title}"? This cannot be undone.`)) return
    await supabase.from('notices').delete().eq('id', n.id)
    loadData()
  }

  const canPost = role === 'principal' || role === 'super_admin' || role === 'faculty'
  const canEditNotice = (n: Notice) =>
    role === 'principal' || role === 'super_admin' || (role === 'faculty' && n.posted_by === user?.id)

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading institutional notices…</span>
      </div>
    )
  }

  const today = new Date().toISOString().slice(0, 10)
  const activeNotices = notices.filter(n => !n.expiry_date || n.expiry_date >= today)
  const expiredNotices = notices.filter(n => n.expiry_date && n.expiry_date < today)
  const displayed = showExpired ? expiredNotices : activeNotices

  return (
    <>
      <PageHeader
        title="Institutional Notices"
        subtitle="Broadcast campus announcements, administrative circulars, and departmental updates"
        icon="📢"
        accent="amber"
        action={canPost ? (
          <button id="notice-new" className="btn btn-primary" onClick={() => {
            setEditing(null)
            setForm({ target_audience: 'all' })
            setFormErrors({})
            setShowModal(true)
            setError(null)
          }}>
            <span>+</span> Post Notice
          </button>
        ) : undefined}
      />

      {/* Toggle expired */}
      <div className="toolbar">
        <div className="toolbar-left">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', color: 'var(--slate-700)', cursor: 'pointer', fontWeight: 500 }}>
            <input type="checkbox" checked={showExpired} onChange={e => setShowExpired(e.target.checked)} />
            Show expired announcements
          </label>
        </div>
        <div className="text-sm text-muted font-semibold">{displayed.length} bulletin{displayed.length !== 1 ? 's' : ''}</div>
      </div>

      {displayed.length === 0 ? (
        <div className="panel">
          <div className="empty-state">
            <div className="empty-state-icon">📢</div>
            <div className="empty-state-title">{showExpired ? 'No expired notices' : 'No active bulletins on board'}</div>
            <div className="empty-state-desc">New institutional circulars will be published here.</div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {displayed.map(n => {
            const isExpanded = expanded === n.id
            const isExpired = n.expiry_date && n.expiry_date < today

            return (
              <div
                key={n.id}
                className="card"
                style={{
                  padding: '20px 24px',
                  borderLeft: isExpired ? '4px solid var(--slate-400)' : '4px solid var(--primary)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
                  <div style={{ flex: 1 }}>
                    <button
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                        padding: 0,
                        width: '100%',
                      }}
                      onClick={() => setExpanded(isExpanded ? null : n.id)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                        <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--slate-900)' }}>
                          {n.title}
                        </h3>
                        {isExpired && (
                          <span className="badge badge-neutral">Expired</span>
                        )}
                        <span className="badge badge-info" style={{ textTransform: 'capitalize' }}>
                          Audience: {n.target_audience === 'all' ? 'All Campus' : n.target_audience}
                        </span>
                      </div>
                      <div className="text-xs text-muted" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>📅 Posted: {n.post_date}</span>
                        {n.expiry_date && <span>• ⏳ Expires: {n.expiry_date}</span>}
                        <span style={{ color: 'var(--primary)', fontWeight: 500, marginLeft: 'auto' }}>
                          {isExpanded ? '▲ Hide details' : '▼ Read full announcement'}
                        </span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div
                        style={{
                          marginTop: 16,
                          paddingTop: 16,
                          borderTop: '1px solid var(--slate-100)',
                          fontSize: '14px',
                          color: 'var(--slate-700)',
                          lineHeight: 1.65,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {n.body}
                      </div>
                    )}
                  </div>

                  {canEditNotice(n) && (
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => {
                        setEditing(n)
                        setForm({ ...n })
                        setFormErrors({})
                        setShowModal(true)
                        setError(null)
                      }}>Edit</button>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDelete(n)}>Delete</button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{editing ? 'Edit Notice' : 'Post Campus Notice'}</h2>
                <p className="card-subtitle">Broadcast message to students and staff</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-group">
              <label className="form-label">Notice Subject / Title <span className="req">*</span></label>
              <input
                className="form-input"
                placeholder="e.g. Schedule for Mid-Term Practical Examinations"
                value={form.title ?? ''}
                onChange={e => { setForm(f => ({ ...f, title: e.target.value })); setFormErrors(fe => ({ ...fe, title: undefined })) }}
              />
              {formErrors.title && <span className="form-error">{formErrors.title}</span>}
            </div>
            <div className="form-group">
              <label className="form-label">Notice Content & Description <span className="req">*</span></label>
              <textarea
                className="form-textarea"
                placeholder="Enter the full official statement or circular instructions…"
                style={{ minHeight: 140 }}
                value={form.body ?? ''}
                onChange={e => { setForm(f => ({ ...f, body: e.target.value })); setFormErrors(fe => ({ ...fe, body: undefined })) }}
              />
              {formErrors.body && <span className="form-error">{formErrors.body}</span>}
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Target Audience</label>
                <select className="form-select" value={form.target_audience ?? 'all'} onChange={e => setForm(f => ({ ...f, target_audience: e.target.value as Notice['target_audience'], target_id: undefined }))}>
                  <option value="all">Entire Institution</option>
                  <option value="department">Specific Department</option>
                  <option value="section">Specific Section</option>
                </select>
              </div>
              {form.target_audience === 'department' && (
                <div className="form-group">
                  <label className="form-label">Department</label>
                  <select className="form-select" value={form.target_id ?? ''} onChange={e => setForm(f => ({ ...f, target_id: e.target.value }))}>
                    <option value="">Select department</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
              )}
              {form.target_audience === 'section' && (
                <div className="form-group">
                  <label className="form-label">Section</label>
                  <select className="form-select" value={form.target_id ?? ''} onChange={e => setForm(f => ({ ...f, target_id: e.target.value }))}>
                    <option value="">Select section</option>
                    {sections.map(s => <option key={s.id} value={s.id}>{s.name} ({s.academic_year})</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Expiration Date (Optional)</label>
              <input type="date" className="form-input" value={form.expiry_date ?? ''} onChange={e => setForm(f => ({ ...f, expiry_date: e.target.value }))} />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="notice-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Publishing…' : 'Publish Notice'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
