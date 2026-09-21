'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { HostelAllocation, Student } from '@/lib/types/database.types'

const STATUS_LABELS: Record<string, string> = {
  allocated: 'Allocated',
  vacant: 'Vacant',
  requested: 'Requested',
  vacated: 'Vacated',
}

const STATUS_CLASS: Record<string, string> = {
  allocated: 'status-green',
  vacant: 'status-muted',
  requested: 'status-amber',
  vacated: 'status-muted',
}

interface FormErrors { block?: string; room_number?: string }

export default function HostelPage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [records, setRecords] = useState<HostelAllocation[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<HostelAllocation | null>(null)
  const [form, setForm] = useState<Partial<HostelAllocation>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    let query = supabase
      .from('hostel_allocations')
      .select('*, students(name, email)')
      .order('created_at', { ascending: false })

    if (role === 'student' && profile?.student_id) {
      query = query.eq('student_id', profile.student_id)
    }

    const [hostRes, studRes] = await Promise.all([
      query,
      (role !== 'student')
        ? supabase.from('students').select('id, name').eq('status', 'active').limit(200)
        : Promise.resolve({ data: [] }),
    ])

    setRecords((hostRes.data ?? []) as HostelAllocation[])
    setStudents((studRes.data ?? []) as Student[])
    setLoading(false)
  }

  function openNew(isRequest = false) {
    setEditing(null)
    setForm({
      status: isRequest ? 'requested' : 'allocated',
      allocation_date: new Date().toISOString().slice(0, 10),
      ...(role === 'student' ? { student_id: profile?.student_id ?? undefined } : {}),
    })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function openEdit(r: HostelAllocation) {
    setEditing(r)
    setForm({ ...r })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.block?.trim()) errs.block = 'Block / building is required.'
    if (!form.room_number?.trim()) errs.room_number = 'Room number is required.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setSaving(true)
    setError(null)
    const payload = {
      student_id: form.student_id,
      block: form.block,
      room_number: form.room_number,
      allocation_date: form.allocation_date || null,
      status: form.status,
      remarks: form.remarks || null,
    }
    const res = editing
      ? await supabase.from('hostel_allocations').update(payload).eq('id', editing.id)
      : await supabase.from('hostel_allocations').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleVacate(r: HostelAllocation) {
    const studentName = (r as any).students?.name ?? 'this student'
    if (!confirm(`Vacate room ${r.block}-${r.room_number} for ${studentName}? Status will be set to Vacated.`)) return
    await supabase.from('hostel_allocations').update({ status: 'vacated' }).eq('id', r.id)
    loadData()
  }

  async function handleDelete(r: HostelAllocation) {
    const studentName = (r as any).students?.name ?? 'this student'
    if (!confirm(`Delete hostel record for ${studentName} (${r.block}-${r.room_number})? This action cannot be undone.`)) return
    await supabase.from('hostel_allocations').delete().eq('id', r.id)
    loadData()
  }

  const canWrite = role === 'principal' || role === 'super_admin'

  // Occupancy summary by block
  const blockMap = new Map<string, { allocated: number; total: number }>()
  records.forEach(r => {
    if (!r.block) return
    const b = blockMap.get(r.block) ?? { allocated: 0, total: 0 }
    b.total += 1
    if (r.status === 'allocated') b.allocated += 1
    blockMap.set(r.block, b)
  })
  const blockSummary = Array.from(blockMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))

  const filtered = records.filter(r => {
    const studentName = (r as any).students?.name ?? ''
    if (search && !studentName.toLowerCase().includes(search.toLowerCase())) return false
    if (filterStatus !== 'all' && r.status !== filterStatus) return false
    return true
  })

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading hostel records…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Hostel & Accommodation"
        subtitle="Manage resident room allocations, block occupancy capacity, and student housing requests"
        icon="🏢"
        accent="teal"
        action={
          <div style={{ display: 'flex', gap: 10 }}>
            {role === 'student' && (
              <button id="hostel-request" className="btn btn-secondary" onClick={() => openNew(true)}>
                <span>+</span> Request Room Allocation
              </button>
            )}
            {canWrite && (
              <button id="hostel-new" className="btn btn-primary" onClick={() => openNew(false)}>
                <span>+</span> Allocate Room
              </button>
            )}
          </div>
        }
      />

      {/* Occupancy summary */}
      {blockSummary.length > 0 && (
        <div className="panel" style={{ marginBottom: 24 }}>
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Hostel Block Occupancy</h2>
              <p className="card-subtitle">Active room allocations by residential hall</p>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 16 }}>
            {blockSummary.map(([block, { allocated, total }]) => (
              <div
                key={block}
                style={{
                  background: 'var(--slate-50)',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border-color)',
                  padding: '16px',
                }}
              >
                <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--slate-900)' }}>Block {block}</div>
                <div style={{ fontSize: '13px', color: 'var(--slate-600)', marginTop: 6 }}>
                  <span style={{ color: 'var(--success-text)', fontWeight: 700 }}>{allocated}</span> / {total} occupied
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter toolbar */}
      {role !== 'student' && (
        <div className="toolbar">
          <div className="toolbar-left">
            <div className="search-input-wrapper">
              <span className="search-icon">🔍</span>
              <input
                className="form-input"
                placeholder="Search by student name…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <select className="form-select" style={{ width: 170 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="text-sm text-muted font-semibold">{filtered.length} resident{filtered.length !== 1 ? 's' : ''}</div>
        </div>
      )}

      <div className="panel">
        <div className="table-wrapper">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🏢</div>
              <div className="empty-state-title">No hostel allocations found</div>
              <div className="empty-state-desc">Allocate a room above or adjust your search parameters.</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Block</th>
                  <th>Room No.</th>
                  <th>Allocation Date</th>
                  <th>Status</th>
                  <th>Remarks</th>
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
                    <td className="text-sm font-semibold">Block {r.block}</td>
                    <td className="text-sm tabular-nums">{r.room_number}</td>
                    <td className="text-sm text-muted tabular-nums">{r.allocation_date ?? '—'}</td>
                    <td>
                      <span className={`status ${STATUS_CLASS[r.status] || 'status-muted'}`}>
                        {STATUS_LABELS[r.status] || r.status}
                      </span>
                    </td>
                    <td className="text-sm text-muted">{r.remarks ?? '—'}</td>
                    {canWrite && (
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => openEdit(r)}>Edit</button>
                          {r.status === 'allocated' && (
                            <button className="btn btn-secondary btn-sm" onClick={() => handleVacate(r)}>Vacate</button>
                          )}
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
                  {editing ? 'Edit Hostel Allocation' : form.status === 'requested' ? 'Room Allocation Request' : 'Allocate Hostel Room'}
                </h2>
                <p className="card-subtitle">Specify residence block and room number</p>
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
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Block / Building <span className="req">*</span></label>
                <input
                  className="form-input"
                  placeholder="e.g. A, B, Boys Hostel 1"
                  value={form.block ?? ''}
                  onChange={e => { setForm(f => ({ ...f, block: e.target.value })); setFormErrors(fe => ({ ...fe, block: undefined })) }}
                />
                {formErrors.block && <span className="form-error">{formErrors.block}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Room Number <span className="req">*</span></label>
                <input
                  className="form-input"
                  placeholder="e.g. 204, G-12"
                  value={form.room_number ?? ''}
                  onChange={e => { setForm(f => ({ ...f, room_number: e.target.value })); setFormErrors(fe => ({ ...fe, room_number: undefined })) }}
                />
                {formErrors.room_number && <span className="form-error">{formErrors.room_number}</span>}
              </div>
            </div>
            {canWrite && (
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Allocation Status</label>
                  <select className="form-select" value={form.status ?? 'allocated'} onChange={e => setForm(f => ({ ...f, status: e.target.value as HostelAllocation['status'] }))}>
                    {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Allocation Date</label>
                  <input type="date" className="form-input" value={form.allocation_date ?? ''} onChange={e => setForm(f => ({ ...f, allocation_date: e.target.value }))} />
                </div>
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Remarks / Special Requirements</label>
              <textarea className="form-textarea" placeholder="Optional notes regarding warden approval, bunk assignment…" value={form.remarks ?? ''} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="hostel-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save Allocation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
