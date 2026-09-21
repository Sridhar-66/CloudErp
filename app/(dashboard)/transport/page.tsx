'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Transport, Student } from '@/lib/types/database.types'

const STATUS_CLASS: Record<string, string> = {
  active: 'badge-success',
  requested: 'badge-warning',
  inactive: 'badge-neutral',
}

interface FormErrors { route_name?: string }

export default function TransportPage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [records, setRecords] = useState<Transport[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Transport | null>(null)
  const [form, setForm] = useState<Partial<Transport>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filterStatus, setFilterStatus] = useState('all')

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    let query = supabase
      .from('transport_assignments')
      .select('*, students(name, email)')
      .order('created_at', { ascending: false })

    if (role === 'student' && profile?.student_id) {
      query = query.eq('student_id', profile.student_id)
    }

    const [tRes, sRes] = await Promise.all([
      query,
      (role !== 'student')
        ? supabase.from('students').select('id, name').eq('status', 'active').limit(200)
        : Promise.resolve({ data: [] }),
    ])
    setRecords((tRes.data ?? []) as Transport[])
    setStudents((sRes.data ?? []) as Student[])
    setLoading(false)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.route_name?.trim()) errs.route_name = 'Route name is required.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setSaving(true)
    setError(null)
    const payload = {
      student_id: role === 'student' ? profile?.student_id : form.student_id,
      route_name: form.route_name,
      pickup_point: form.pickup_point || null,
      vehicle_number: form.vehicle_number || null,
      driver_name: form.driver_name || null,
      status: role === 'student' ? 'requested' : (form.status ?? 'active'),
    }
    const res = editing
      ? await supabase.from('transport_assignments').update(payload).eq('id', editing.id)
      : await supabase.from('transport_assignments').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDelete(r: Transport) {
    const studentName = (r as any).students?.name ?? 'this student'
    if (!confirm(`Delete transport assignment for ${studentName} on route "${r.route_name}"?`)) return
    await supabase.from('transport_assignments').delete().eq('id', r.id)
    loadData()
  }

  const canWrite = role === 'principal' || role === 'super_admin'

  const routeMap = new Map<string, { vehicle: string | null; driver: string | null; count: number }>()
  records.forEach(r => {
    const existing = routeMap.get(r.route_name)
    if (existing) existing.count += 1
    else routeMap.set(r.route_name, { vehicle: r.vehicle_number, driver: r.driver_name, count: 1 })
  })
  const routeSummary = Array.from(routeMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))

  const filtered = records.filter(r => filterStatus === 'all' || r.status === filterStatus)

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading transport logistics…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Campus Transport"
        subtitle="Manage fleet routes, boarding pickup points, and student vehicle assignments"
        icon="🚌"
        accent="yellow"
        action={
          <div style={{ display: 'flex', gap: 10 }}>
            {role === 'student' && (
              <button id="transport-request" className="btn btn-secondary" onClick={() => { setEditing(null); setForm({ status: 'requested' }); setFormErrors({}); setShowModal(true); setError(null) }}>
                <span>+</span> Request Route Change
              </button>
            )}
            {canWrite && (
              <button id="transport-new" className="btn btn-primary" onClick={() => { setEditing(null); setForm({ status: 'active' }); setFormErrors({}); setShowModal(true); setError(null) }}>
                <span>+</span> Assign Route
              </button>
            )}
          </div>
        }
      />

      {/* Route summary panel */}
      {routeSummary.length > 0 && role !== 'student' && (
        <div className="panel" style={{ marginBottom: 24 }}>
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Active Fleet Routes</h2>
              <p className="card-subtitle">Vehicles and assigned passenger rosters</p>
            </div>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bus Route</th>
                  <th>Vehicle Number</th>
                  <th>Driver Name</th>
                  <th className="num">Allocated Students</th>
                </tr>
              </thead>
              <tbody>
                {routeSummary.map(([route, info]) => (
                  <tr key={route}>
                    <td style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{route}</td>
                    <td className="text-sm font-semibold text-muted">{info.vehicle ?? '—'}</td>
                    <td className="text-sm text-muted">{info.driver ?? '—'}</td>
                    <td className="num tabular-nums font-semibold" style={{ color: 'var(--primary)' }}>{info.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Filter toolbar */}
      {role !== 'student' && (
        <div className="toolbar">
          <div className="toolbar-left">
            <select className="form-select" style={{ width: 170 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="active">Active Pass</option>
              <option value="requested">Pending Request</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="text-sm text-muted font-semibold">{filtered.length} passenger{filtered.length !== 1 ? 's' : ''}</div>
        </div>
      )}

      <div className="panel">
        <div className="table-wrapper">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🚌</div>
              <div className="empty-state-title">No transport assignments found</div>
              <div className="empty-state-desc">Assign a student to a route or adjust your search filters.</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Assigned Route</th>
                  <th>Pickup Point / Stop</th>
                  <th>Vehicle No.</th>
                  <th>Driver Contact</th>
                  <th>Pass Status</th>
                  {canWrite && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{(r as any).students?.name ?? '—'}</div>
                      <div className="text-xs text-muted">{(r as any).students?.email ?? ''}</div>
                    </td>
                    <td className="text-sm font-semibold">{r.route_name}</td>
                    <td className="text-sm text-muted">{r.pickup_point ?? '—'}</td>
                    <td className="text-sm text-muted tabular-nums">{r.vehicle_number ?? '—'}</td>
                    <td className="text-sm text-muted">{r.driver_name ?? '—'}</td>
                    <td>
                      <span className={`badge ${STATUS_CLASS[r.status] ?? 'badge-neutral'}`} style={{ textTransform: 'capitalize' }}>
                        {r.status}
                      </span>
                    </td>
                    {canWrite && (
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => { setEditing(r); setForm({ ...r }); setFormErrors({}); setShowModal(true); setError(null) }}>Edit</button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r)}>Delete</button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">
                  {editing ? 'Edit Transport Assignment' : role === 'student' ? 'Request Bus Route Change' : 'Assign Bus Route'}
                </h2>
                <p className="card-subtitle">Select route details and pickup landmark</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            {role !== 'student' && (
              <div className="form-group">
                <label className="form-label">Student <span className="req">*</span></label>
                <select className="form-select" value={form.student_id ?? ''} onChange={e => setForm(f => ({ ...f, student_id: e.target.value }))}>
                  <option value="">Select student</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Route Name / Line <span className="req">*</span></label>
              <input
                className="form-input"
                placeholder="e.g. Route 4 — Central Station to Campus"
                value={form.route_name ?? ''}
                onChange={e => { setForm(f => ({ ...f, route_name: e.target.value })); setFormErrors(fe => ({ ...fe, route_name: undefined })) }}
              />
              {formErrors.route_name && <span className="form-error">{formErrors.route_name}</span>}
            </div>
            <div className="form-group">
              <label className="form-label">Pickup Point / Boarding Landmark</label>
              <input className="form-input" placeholder="e.g. City Mall Bus Stop" value={form.pickup_point ?? ''} onChange={e => setForm(f => ({ ...f, pickup_point: e.target.value }))} />
            </div>
            {canWrite && (
              <>
                <div className="form-row">
                  <div className="form-group"><label className="form-label">Vehicle Registration No.</label><input className="form-input" placeholder="e.g. KA-01-AB-1234" value={form.vehicle_number ?? ''} onChange={e => setForm(f => ({ ...f, vehicle_number: e.target.value }))} /></div>
                  <div className="form-group"><label className="form-label">Driver Name</label><input className="form-input" placeholder="e.g. Ramesh Kumar" value={form.driver_name ?? ''} onChange={e => setForm(f => ({ ...f, driver_name: e.target.value }))} /></div>
                </div>
                <div className="form-group">
                  <label className="form-label">Pass Status</label>
                  <select className="form-select" value={form.status ?? 'active'} onChange={e => setForm(f => ({ ...f, status: e.target.value as Transport['status'] }))}>
                    <option value="active">Active Pass</option>
                    <option value="inactive">Inactive</option>
                    <option value="requested">Pending Approval</option>
                  </select>
                </div>
              </>
            )}
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="transport-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save Assignment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
