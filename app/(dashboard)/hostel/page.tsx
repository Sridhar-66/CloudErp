'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { HostelAllocation, Student } from '@/lib/types/database.types'

const STATUS_LABELS: Record<string, string> = {
  allocated: 'Allocated', vacant: 'Vacant', requested: 'Requested', vacated: 'Vacated',
}
const STATUS_CLASS: Record<string, string> = {
  allocated: 'status-green', vacant: 'status-muted', requested: 'status-brass', vacated: 'status-muted',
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

  if (loading) return <div className="loading">Loading hostel…</div>

  return (
    <>
      <PageHeader
        title="Hostel"
        subtitle="Hostel room allocations and requests"
        action={
          <div style={{ display: 'flex', gap: 8 }}>
            {role === 'student' && (
              <button id="hostel-request" className="btn btn-secondary" onClick={() => openNew(true)}>Request allocation</button>
            )}
            {canWrite && (
              <button id="hostel-new" className="btn btn-primary" onClick={() => openNew(false)}>Allocate room</button>
            )}
          </div>
        }
      />

      {/* Occupancy summary */}
      {blockSummary.length > 0 && (
        <div className="panel" style={{ marginBottom: 24 }}>
          <div className="panel-header"><h2 className="panel-title">Occupancy by block</h2></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 1, background: 'var(--line)', border: '1px solid var(--line)' }}>
            {blockSummary.map(([block, { allocated, total }]) => (
              <div key={block} style={{ background: 'var(--paper)', padding: '16px 20px' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-md)', fontWeight: 300 }}>{block}</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)', marginTop: 4 }}>
                  <span style={{ color: 'var(--sage)' }}>{allocated}</span> / {total} allocated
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
            <input
              className="form-input"
              style={{ width: 220, padding: '6px 0' }}
              placeholder="Search by student name…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <select className="form-select" style={{ width: 160 }} value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="all">All statuses</option>
              {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="text-sm text-muted">{filtered.length} record{filtered.length !== 1 ? 's' : ''}</div>
        </div>
      )}

      <div className="panel">
        <div className="table-wrapper">
          {filtered.length === 0 ? (
            <div className="empty-state">No hostel records found.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Block</th>
                  <th>Room</th>
                  <th>Allocation date</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  {canWrite && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 500 }}>{(r as any).students?.name ?? '—'}</td>
                    <td className="text-sm">{r.block}</td>
                    <td className="text-sm">{r.room_number}</td>
                    <td className="text-sm text-muted">{r.allocation_date ?? '—'}</td>
                    <td><span className={`status ${STATUS_CLASS[r.status]}`}>{STATUS_LABELS[r.status]}</span></td>
                    <td className="text-sm text-muted">{r.remarks ?? '—'}</td>
                    {canWrite && (
                      <td>
                        <div style={{ display: 'flex', gap: 8 }}>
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
              <h2 className="modal-title">{editing ? 'Edit hostel record' : form.status === 'requested' ? 'Room change request' : 'Allocate room'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            {role !== 'student' && (
              <div className="form-group">
                <label className="form-label">Student *</label>
                <select className="form-select" value={form.student_id ?? ''} onChange={e => setForm(f => ({ ...f, student_id: e.target.value }))}>
                  <option value="">Select student</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Block / building *</label>
                <input className="form-input" value={form.block ?? ''} onChange={e => { setForm(f => ({ ...f, block: e.target.value })); setFormErrors(fe => ({ ...fe, block: undefined })) }} />
                {formErrors.block && <span className="form-error">{formErrors.block}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Room number *</label>
                <input className="form-input" value={form.room_number ?? ''} onChange={e => { setForm(f => ({ ...f, room_number: e.target.value })); setFormErrors(fe => ({ ...fe, room_number: undefined })) }} />
                {formErrors.room_number && <span className="form-error">{formErrors.room_number}</span>}
              </div>
            </div>
            {canWrite && (
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="form-select" value={form.status ?? 'allocated'} onChange={e => setForm(f => ({ ...f, status: e.target.value as HostelAllocation['status'] }))}>
                    {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Allocation date</label>
                  <input type="date" className="form-input" value={form.allocation_date ?? ''} onChange={e => setForm(f => ({ ...f, allocation_date: e.target.value }))} />
                </div>
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Remarks</label>
              <textarea className="form-textarea" value={form.remarks ?? ''} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="hostel-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
