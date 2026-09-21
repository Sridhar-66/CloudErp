'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Placement, PlacementApplication } from '@/lib/types/database.types'

const APP_STATUS_CLASS: Record<string, string> = {
  applied: 'badge-info',
  shortlisted: 'badge-warning',
  selected: 'badge-success',
  rejected: 'badge-danger',
}

interface FormErrors { company_name?: string; role?: string }

export default function PlacementsPage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [placements, setPlacements] = useState<Placement[]>([])
  const [myApps, setMyApps] = useState<PlacementApplication[]>([])
  const [allApps, setAllApps] = useState<PlacementApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Placement | null>(null)
  const [form, setForm] = useState<Partial<Placement>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'opportunities' | 'applications'>('opportunities')
  const [expandedElig, setExpandedElig] = useState<string | null>(null)

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    const [plRes, appRes] = await Promise.all([
      supabase.from('placements').select('*').order('created_at', { ascending: false }),
      role === 'student' && profile?.student_id
        ? supabase.from('placement_applications').select('*, placements(company_name, role)').eq('student_id', profile.student_id)
        : (role === 'principal' || role === 'super_admin')
          ? supabase.from('placement_applications').select('*, placements(company_name, role), students(name)').order('applied_at', { ascending: false })
          : Promise.resolve({ data: [] }),
    ])
    setPlacements((plRes.data ?? []) as Placement[])
    if (role === 'student') setMyApps((appRes.data ?? []) as PlacementApplication[])
    else setAllApps((appRes.data ?? []) as PlacementApplication[])
    setLoading(false)
  }

  async function handleApply(placementId: string) {
    if (!profile?.student_id) return
    setSaving(true)
    const { error } = await supabase.from('placement_applications').insert({
      placement_id: placementId,
      student_id: profile.student_id,
      status: 'applied',
    })
    setSaving(false)
    if (error) alert(error.message)
    else loadData()
  }

  async function handleWithdraw(a: PlacementApplication) {
    const company = (a as any).placements?.company_name ?? 'this opportunity'
    if (!confirm(`Withdraw your application for ${company}?`)) return
    await supabase.from('placement_applications').delete().eq('id', a.id)
    loadData()
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.company_name?.trim()) errs.company_name = 'Company name is required.'
    if (!form.role?.trim()) errs.role = 'Role / position is required.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setSaving(true)
    setError(null)
    const payload = {
      company_name: form.company_name,
      role: form.role,
      eligibility_criteria: form.eligibility_criteria || null,
      package_ctc: form.package_ctc || null,
      application_deadline: form.application_deadline || null,
      status: form.status ?? 'open',
    }
    const res = editing
      ? await supabase.from('placements').update(payload).eq('id', editing.id)
      : await supabase.from('placements').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleUpdateAppStatus(id: string, status: PlacementApplication['status']) {
    await supabase.from('placement_applications').update({ status }).eq('id', id)
    loadData()
  }

  async function handleDelete(p: Placement) {
    if (!confirm(`Delete opportunity at ${p.company_name} (${p.role})? This will also remove all applications.`)) return
    await supabase.from('placements').delete().eq('id', p.id)
    loadData()
  }

  const canWrite = role === 'principal' || role === 'super_admin'
  const appliedIds = new Set(myApps.map(a => a.placement_id))

  // Student stats
  const mySelected = myApps.filter(a => a.status === 'selected').length
  const myShortlisted = myApps.filter(a => a.status === 'shortlisted').length
  const myPending = myApps.filter(a => a.status === 'applied').length

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading placement opportunities…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Training & Placements"
        subtitle="Manage corporate recruiting drives, campus placement openings, and student job applications"
        icon="🎯"
        accent="fuchsia"
        action={canWrite ? (
          <button id="placement-new" className="btn btn-primary" onClick={() => {
            setEditing(null); setForm({ status: 'open' }); setFormErrors({}); setShowModal(true); setError(null)
          }}>
            <span>+</span> Add Placement Drive
          </button>
        ) : undefined}
      />

      {/* Student summary */}
      {role === 'student' && myApps.length > 0 && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Total Applications</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-blue-bg)', color: 'var(--chip-blue-text)' }}>
                💼
              </div>
            </div>
            <div className="stat-value">{myApps.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Shortlisted</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-amber-bg)', color: 'var(--chip-amber-text)' }}>
                ⭐
              </div>
            </div>
            <div className="stat-value" style={{ color: 'var(--warning-text)' }}>{myShortlisted}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Offers / Selected</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-emerald-bg)', color: 'var(--chip-emerald-text)' }}>
                🎉
              </div>
            </div>
            <div className="stat-value" style={{ color: 'var(--success-text)' }}>{mySelected}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">In Review</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-slate-bg)', color: 'var(--chip-slate-text)' }}>
                ⏳
              </div>
            </div>
            <div className="stat-value">{myPending}</div>
          </div>
        </div>
      )}

      {/* Tab switcher */}
      <div className="tabs-container">
        {(['opportunities', 'applications'] as const).map(t => (
          <button
            key={t}
            className={`tab-btn${tab === t ? ' active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'opportunities' ? 'Job Openings & Drives' : 'Candidate Applications'}
          </button>
        ))}
      </div>

      {tab === 'opportunities' && (
        <div className="panel">
          <div className="table-wrapper">
            {placements.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">🎯</div>
                <div className="empty-state-title">No placement opportunities found</div>
                <div className="empty-state-desc">Upcoming campus recruitments will be listed here.</div>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Company Name</th>
                    <th>Role / Position</th>
                    <th>Compensation (CTC)</th>
                    <th>Application Deadline</th>
                    <th>Eligibility Criteria</th>
                    <th>Drive Status</th>
                    {(role === 'student' || canWrite) && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {placements.map(p => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{p.company_name}</div>
                      </td>
                      <td className="text-sm font-semibold">{p.role}</td>
                      <td className="text-sm tabular-nums" style={{ color: 'var(--success-text)', fontWeight: 600 }}>
                        {p.package_ctc ?? '—'}
                      </td>
                      <td className="text-sm text-muted tabular-nums">{p.application_deadline ?? '—'}</td>
                      <td>
                        {p.eligibility_criteria ? (
                          <div>
                            <button
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: 'var(--primary)',
                                fontSize: '12px',
                                fontWeight: 600,
                                padding: 0,
                              }}
                              onClick={() => setExpandedElig(expandedElig === p.id ? null : p.id)}
                            >
                              {expandedElig === p.id ? '▲ Hide Criteria' : '▼ View Criteria'}
                            </button>
                            {expandedElig === p.id && (
                              <div
                                style={{
                                  marginTop: 8,
                                  fontSize: '12px',
                                  color: 'var(--slate-700)',
                                  background: 'var(--slate-50)',
                                  border: '1px solid var(--border-color)',
                                  padding: '8px 12px',
                                  borderRadius: 'var(--radius)',
                                  maxWidth: 300,
                                  whiteSpace: 'pre-wrap',
                                  lineHeight: 1.5,
                                }}
                              >
                                {p.eligibility_criteria}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${p.status === 'open' ? 'badge-success' : 'badge-neutral'}`}>
                          {p.status === 'open' ? 'Active / Open' : 'Closed'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          {role === 'student' && p.status === 'open' && (
                            appliedIds.has(p.id) ? (
                              <span className="badge badge-info">Applied</span>
                            ) : (
                              <button className="btn btn-primary btn-sm" onClick={() => handleApply(p.id)} disabled={saving}>
                                Apply Now
                              </button>
                            )
                          )}
                          {canWrite && (
                            <>
                              <button className="btn btn-secondary btn-sm" onClick={() => { setEditing(p); setForm({ ...p }); setFormErrors({}); setShowModal(true); setError(null) }}>Edit</button>
                              <button className="btn btn-danger btn-sm" onClick={() => handleDelete(p)}>Delete</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'applications' && (
        <div className="panel">
          <div className="table-wrapper">
            {(role === 'student' ? myApps : allApps).length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">📄</div>
                <div className="empty-state-title">No candidate applications found</div>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    {canWrite && <th>Student Name</th>}
                    <th>Company</th>
                    <th>Applied Role</th>
                    <th>Application Date</th>
                    <th>Stage Status</th>
                    {(canWrite || role === 'student') && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {(role === 'student' ? myApps : allApps).map(a => (
                    <tr key={a.id}>
                      {canWrite && (
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{(a as any).students?.name ?? '—'}</div>
                        </td>
                      )}
                      <td style={{ fontWeight: 600 }}>{(a as any).placements?.company_name ?? '—'}</td>
                      <td className="text-sm">{(a as any).placements?.role ?? '—'}</td>
                      <td className="text-sm text-muted tabular-nums">{a.applied_at?.slice(0, 10)}</td>
                      <td>
                        <span className={`badge ${APP_STATUS_CLASS[a.status] || 'badge-neutral'}`} style={{ textTransform: 'capitalize' }}>
                          {a.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {canWrite ? (
                          <select
                            className="form-select"
                            style={{ width: 140, fontSize: '12px', padding: '5px 24px 5px 10px' }}
                            value={a.status}
                            onChange={e => handleUpdateAppStatus(a.id, e.target.value as PlacementApplication['status'])}
                          >
                            <option value="applied">Applied</option>
                            <option value="shortlisted">Shortlisted</option>
                            <option value="selected">Selected</option>
                            <option value="rejected">Rejected</option>
                          </select>
                        ) : (
                          role === 'student' && a.status === 'applied' && (
                            <button className="btn btn-danger btn-sm" onClick={() => handleWithdraw(a)}>
                              Withdraw
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{editing ? 'Edit Placement Drive' : 'New Placement Drive'}</h2>
                <p className="card-subtitle">Recruiting company details and compensation</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Company Name <span className="req">*</span></label>
                <input
                  className="form-input"
                  placeholder="e.g. Google, Microsoft, Infosys"
                  value={form.company_name ?? ''}
                  onChange={e => { setForm(f => ({ ...f, company_name: e.target.value })); setFormErrors(fe => ({ ...fe, company_name: undefined })) }}
                />
                {formErrors.company_name && <span className="form-error">{formErrors.company_name}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Role / Position Title <span className="req">*</span></label>
                <input
                  className="form-input"
                  placeholder="e.g. Associate Software Engineer"
                  value={form.role ?? ''}
                  onChange={e => { setForm(f => ({ ...f, role: e.target.value })); setFormErrors(fe => ({ ...fe, role: undefined })) }}
                />
                {formErrors.role && <span className="form-error">{formErrors.role}</span>}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Annual Package / CTC</label>
                <input className="form-input" placeholder="e.g. ₹8.5 LPA" value={form.package_ctc ?? ''} onChange={e => setForm(f => ({ ...f, package_ctc: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Application Deadline</label>
                <input type="date" className="form-input" value={form.application_deadline ?? ''} onChange={e => setForm(f => ({ ...f, application_deadline: e.target.value }))} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Eligibility Criteria</label>
              <textarea className="form-textarea" placeholder="e.g. B.Tech CS/IT, Min 7.0 CGPA, No active backlogs" value={form.eligibility_criteria ?? ''} onChange={e => setForm(f => ({ ...f, eligibility_criteria: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Opportunity Status</label>
              <select className="form-select" value={form.status ?? 'open'} onChange={e => setForm(f => ({ ...f, status: e.target.value as Placement['status'] }))}>
                <option value="open">Open (Accepting Applications)</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="placement-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save Drive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
