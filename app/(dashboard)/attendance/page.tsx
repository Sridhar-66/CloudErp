'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Attendance, Student, Subject, Section } from '@/lib/types/database.types'

const STATUS_LABELS: Record<string, string> = { present: 'Present', absent: 'Absent', late: 'Late' }
const STATUS_CLASS: Record<string, string> = { present: 'status-green', absent: 'status-red', late: 'status-brass' }

interface BulkRow { student_id: string; name: string; status: 'present' | 'absent' | 'late' }

export default function AttendancePage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [records, setRecords] = useState<Attendance[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [sections, setSections] = useState<Section[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'history' | 'bulk'>('history')

  // Single-mark modal
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Attendance | null>(null)
  const [form, setForm] = useState<Partial<Omit<Attendance, 'marked_by'> & { marked_by?: string }>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // Bulk mark
  const [bulkSection, setBulkSection] = useState('')
  const [bulkSubject, setBulkSubject] = useState('')
  const [bulkDate, setBulkDate] = useState(new Date().toISOString().slice(0, 10))
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([])
  const [bulkLoading, setBulkLoading] = useState(false)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [bulkError, setBulkError] = useState<string | null>(null)
  const [bulkSuccess, setBulkSuccess] = useState<string | null>(null)

  // Filters
  const [filterFrom, setFilterFrom] = useState('')
  const [filterTo, setFilterTo] = useState('')
  const [filterSection, setFilterSection] = useState('')
  const [filterSubject, setFilterSubject] = useState('')

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    let query = supabase
      .from('attendance')
      .select('*, students(name), subjects(name), faculty(name)')
      .order('date', { ascending: false })
      .limit(300)

    if (role === 'student' && profile?.student_id) {
      query = query.eq('student_id', profile.student_id)
    } else if (role === 'faculty' && profile?.faculty_id) {
      query = query.eq('marked_by', profile.faculty_id)
    }

    const [attRes, studRes, subjRes, secRes] = await Promise.all([
      query,
      (role !== 'student')
        ? supabase.from('students').select('id, name, section_id').eq('status', 'active').limit(300)
        : Promise.resolve({ data: [] }),
      supabase.from('subjects').select('id, name, code'),
      supabase.from('sections').select('id, name, academic_year'),
    ])

    setRecords((attRes.data ?? []) as Attendance[])
    setStudents((studRes.data ?? []) as Student[])
    setSubjects((subjRes.data ?? []) as Subject[])
    setSections((secRes.data ?? []) as Section[])
    setLoading(false)
  }

  // ── Filters ──────────────────────────────────────────────────────────────
  const filtered = records.filter(r => {
    if (filterFrom && r.date < filterFrom) return false
    if (filterTo && r.date > filterTo) return false
    if (filterSubject && r.subject_id !== filterSubject) return false
    return true
  })

  // ── Single-mark ───────────────────────────────────────────────────────────
  function openNew() {
    setEditing(null)
    setForm({ status: 'present', date: new Date().toISOString().slice(0, 10), marked_by: profile?.faculty_id ?? undefined })
    setFormError(null)
    setShowModal(true)
    setError(null)
  }

  function openEdit(r: Attendance) {
    setEditing(r)
    setForm({ ...r, marked_by: r.marked_by ?? undefined })
    setFormError(null)
    setShowModal(true)
    setError(null)
  }

  async function handleSave() {
    if (!form.student_id) { setFormError('Select a student.'); return }
    if (!form.date) { setFormError('Date is required.'); return }
    setSaving(true)
    setError(null)
    const payload = {
      student_id: form.student_id,
      subject_id: form.subject_id || null,
      date: form.date,
      status: form.status,
      marked_by: profile?.faculty_id ?? null,
    }
    const res = editing
      ? await supabase.from('attendance').update(payload).eq('id', editing.id)
      : await supabase.from('attendance').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDelete(r: Attendance) {
    const name = (r as any).students?.name ?? 'this student'
    if (!confirm(`Delete attendance record for ${name} on ${r.date}?`)) return
    await supabase.from('attendance').delete().eq('id', r.id)
    loadData()
  }

  // ── Bulk mark ─────────────────────────────────────────────────────────────
  async function loadBulkStudents() {
    if (!bulkSection) { setBulkError('Select a section first.'); return }
    setBulkLoading(true)
    setBulkError(null)
    setBulkSuccess(null)
    const res = await supabase.from('students').select('id, name').eq('section_id', bulkSection).eq('status', 'active').order('name')
    const rows: BulkRow[] = (res.data ?? []).map((s: any) => ({ student_id: s.id, name: s.name, status: 'present' as const }))
    setBulkRows(rows)
    setBulkLoading(false)
    if (rows.length === 0) setBulkError('No active students found in this section.')
  }

  function setBulkRowStatus(studentId: string, status: BulkRow['status']) {
    setBulkRows(rows => rows.map(r => r.student_id === studentId ? { ...r, status } : r))
  }

  async function handleBulkSave() {
    if (bulkRows.length === 0) return
    setBulkSaving(true)
    setBulkError(null)
    const rows = bulkRows.map(r => ({
      student_id: r.student_id,
      subject_id: bulkSubject || null,
      section_id: bulkSection || null,
      date: bulkDate,
      status: r.status,
      marked_by: profile?.faculty_id ?? null,
    }))
    const res = await supabase.from('attendance').insert(rows)
    if (res.error) { setBulkError(res.error.message); setBulkSaving(false); return }
    setBulkSuccess(`Attendance marked for ${bulkRows.length} student${bulkRows.length !== 1 ? 's' : ''}.`)
    setBulkRows([])
    loadData()
    setBulkSaving(false)
  }

  const canWrite = role === 'faculty' || role === 'principal' || role === 'super_admin'
  if (loading) return <div className="loading">Loading attendance…</div>

  // Compute summary for student
  const attended = records.filter(r => r.status === 'present').length
  const total = records.length
  const pct = total > 0 ? Math.round((attended / total) * 100) : null

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle="Class attendance records"
        action={canWrite && role !== 'principal' ? (
          <div style={{ display: 'flex', gap: 8 }}>
            <button id="attendance-new" className="btn btn-primary" onClick={openNew}>Mark attendance</button>
          </div>
        ) : undefined}
      />

      {role === 'student' && total > 0 && (
        <div className="stats-grid" style={{ marginBottom: 24 }}>
          <div className="stat-cell">
            <div className="stat-value" style={{ color: pct && pct < 75 ? 'var(--bordeaux)' : 'var(--sage)' }}>{pct ?? '—'}%</div>
            <div className="stat-label">Overall attendance</div>
          </div>
          <div className="stat-cell">
            <div className="stat-value">{attended}</div>
            <div className="stat-label">Classes attended</div>
          </div>
          <div className="stat-cell">
            <div className="stat-value">{total - attended}</div>
            <div className="stat-label">Classes absent</div>
          </div>
        </div>
      )}

      {/* Tabs for faculty/admin */}
      {canWrite && role !== 'principal' && (
        <div style={{ display: 'flex', gap: 0, marginBottom: 20, borderBottom: '1px solid var(--line)' }}>
          {(['history', 'bulk'] as const).map(t => (
            <button
              key={t}
              style={{ padding: '8px 16px', background: 'none', border: 'none', borderBottom: tab === t ? '2px solid var(--brass)' : '2px solid transparent', cursor: 'pointer', fontSize: 'var(--text-sm)', color: tab === t ? 'var(--ink)' : 'var(--ink-muted)', fontFamily: 'var(--font-body)' }}
              onClick={() => setTab(t)}
            >
              {t === 'history' ? 'History' : 'Bulk mark'}
            </button>
          ))}
        </div>
      )}

      {/* ── Bulk mark tab ── */}
      {tab === 'bulk' && canWrite && (
        <div className="panel" style={{ marginBottom: 24 }}>
          <div className="panel-header">
            <h2 className="panel-title">Bulk mark attendance</h2>
          </div>
          {bulkError && <div className="auth-error" style={{ marginBottom: 16 }}>{bulkError}</div>}
          {bulkSuccess && (
            <div style={{ background: 'rgba(92,107,87,0.08)', border: '1px solid var(--sage)', borderRadius: 'var(--radius)', padding: '10px 14px', marginBottom: 16, fontSize: 'var(--text-sm)', color: 'var(--sage)' }}>
              {bulkSuccess}
            </div>
          )}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Section *</label>
              <select className="form-select" value={bulkSection} onChange={e => { setBulkSection(e.target.value); setBulkRows([]); setBulkSuccess(null) }}>
                <option value="">Select section</option>
                {sections.map(s => <option key={s.id} value={s.id}>{s.name} ({s.academic_year})</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Subject</label>
              <select className="form-select" value={bulkSubject} onChange={e => setBulkSubject(e.target.value)}>
                <option value="">All / no subject</option>
                {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Date *</label>
              <input type="date" className="form-input" value={bulkDate} onChange={e => setBulkDate(e.target.value)} />
            </div>
          </div>
          <div style={{ marginBottom: 16 }}>
            <button className="btn btn-secondary" onClick={loadBulkStudents} disabled={bulkLoading || !bulkSection}>
              {bulkLoading ? 'Loading…' : 'Load students'}
            </button>
          </div>

          {bulkRows.length > 0 && (
            <>
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bulkRows.map(r => (
                      <tr key={r.student_id}>
                        <td style={{ fontWeight: 500 }}>{r.name}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 8 }}>
                            {(['present', 'absent', 'late'] as const).map(s => (
                              <button
                                key={s}
                                className={`btn btn-sm`}
                                style={{
                                  background: r.status === s ? (s === 'present' ? 'var(--sage)' : s === 'absent' ? 'var(--bordeaux)' : 'var(--brass)') : 'transparent',
                                  color: r.status === s ? 'var(--paper)' : 'var(--ink-muted)',
                                  border: `1px solid ${s === 'present' ? 'var(--sage)' : s === 'absent' ? 'var(--bordeaux)' : 'var(--brass)'}`,
                                  textTransform: 'capitalize',
                                }}
                                onClick={() => setBulkRowStatus(r.student_id, s)}
                              >
                                {STATUS_LABELS[s]}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
                <button id="attendance-bulk-save" className="btn btn-primary" onClick={handleBulkSave} disabled={bulkSaving}>
                  {bulkSaving ? 'Saving…' : `Save attendance for ${bulkRows.length} students`}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── History tab ── */}
      {tab === 'history' && (
        <>
          {role !== 'student' && (
            <div className="toolbar">
              <div className="toolbar-left">
                <input type="date" className="form-input" style={{ width: 150, padding: '6px 0' }} placeholder="From" value={filterFrom} onChange={e => setFilterFrom(e.target.value)} />
                <span className="text-muted text-sm">to</span>
                <input type="date" className="form-input" style={{ width: 150, padding: '6px 0' }} placeholder="To" value={filterTo} onChange={e => setFilterTo(e.target.value)} />
                <select className="form-select" style={{ width: 160 }} value={filterSubject} onChange={e => setFilterSubject(e.target.value)}>
                  <option value="">All subjects</option>
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {(filterFrom || filterTo || filterSubject) && (
                  <button className="btn btn-secondary btn-sm" onClick={() => { setFilterFrom(''); setFilterTo(''); setFilterSubject('') }}>Clear filters</button>
                )}
              </div>
              <div className="text-sm text-muted">{filtered.length} record{filtered.length !== 1 ? 's' : ''}</div>
            </div>
          )}

          <div className="panel">
            <div className="table-wrapper">
              {filtered.length === 0 ? (
                <div className="empty-state">No attendance records found.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      {role !== 'student' && <th>Student</th>}
                      <th>Subject</th>
                      <th>Status</th>
                      {role !== 'student' && <th>Marked by</th>}
                      {canWrite && role !== 'principal' && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(r => (
                      <tr key={r.id}>
                        <td className="text-sm">{r.date}</td>
                        {role !== 'student' && <td style={{ fontWeight: 500 }}>{(r as any).students?.name ?? '—'}</td>}
                        <td className="text-sm">{(r as any).subjects?.name ?? '—'}</td>
                        <td><span className={`status ${STATUS_CLASS[r.status]}`}>{STATUS_LABELS[r.status]}</span></td>
                        {role !== 'student' && <td className="text-sm text-muted">{(r as any).faculty?.name ?? '—'}</td>}
                        {canWrite && role !== 'principal' && (
                          <td>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <button className="btn btn-secondary btn-sm" onClick={() => openEdit(r)}>Edit</button>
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
        </>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <h2 className="modal-title">{editing ? 'Edit attendance' : 'Mark attendance'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            {formError && <div className="auth-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Student *</label>
                <select className="form-select" value={form.student_id ?? ''} onChange={e => { setForm(f => ({ ...f, student_id: e.target.value })); setFormError(null) }}>
                  <option value="">Select student</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Subject</label>
                <select className="form-select" value={form.subject_id ?? ''} onChange={e => setForm(f => ({ ...f, subject_id: e.target.value || undefined }))}>
                  <option value="">Select subject</option>
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Date *</label>
                <input type="date" className="form-input" value={form.date ?? ''} onChange={e => { setForm(f => ({ ...f, date: e.target.value })); setFormError(null) }} />
              </div>
              <div className="form-group">
                <label className="form-label">Status *</label>
                <select className="form-select" value={form.status ?? 'present'} onChange={e => setForm(f => ({ ...f, status: e.target.value as Attendance['status'] }))}>
                  {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="attendance-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
