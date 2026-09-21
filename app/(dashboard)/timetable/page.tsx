'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Timetable, Department, Section, Subject, Faculty } from '@/lib/types/database.types'

const DAYS: Timetable['day_of_week'][] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

interface FormErrors { day_of_week?: string; period_number?: string; start_time?: string; end_time?: string }

export default function TimetablePage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [slots, setSlots] = useState<Timetable[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [sections, setSections] = useState<Section[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [facultyList, setFacultyList] = useState<Faculty[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Timetable | null>(null)
  const [form, setForm] = useState<Partial<Timetable>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filterDay, setFilterDay] = useState<string>('all')
  const [filterSection, setFilterSection] = useState<string>('all')
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    let query = supabase
      .from('timetable')
      .select('*, departments(name), sections(name), subjects(name), faculty(name)')
      .order('day_of_week')
      .order('period_number')

    if (role === 'faculty' && profile?.faculty_id) {
      query = query.eq('faculty_id', profile.faculty_id)
    } else if (role === 'student' && profile?.student_id) {
      const { data: student } = await supabase
        .from('students').select('section_id').eq('id', profile.student_id).single()
      if (student?.section_id) query = query.eq('section_id', student.section_id)
    }

    const [slotsRes, deptRes, secRes, subjRes, facRes] = await Promise.all([
      query,
      supabase.from('departments').select('id, name, code'),
      supabase.from('sections').select('id, name, academic_year'),
      supabase.from('subjects').select('id, name, code'),
      supabase.from('faculty').select('id, name').eq('status', 'active'),
    ])

    setSlots((slotsRes.data ?? []) as Timetable[])
    setDepartments((deptRes.data ?? []) as Department[])
    setSections((secRes.data ?? []) as Section[])
    setSubjects((subjRes.data ?? []) as Subject[])
    setFacultyList((facRes.data ?? []) as Faculty[])
    setLoading(false)
  }

  function openNew() {
    setEditing(null)
    setForm({ day_of_week: 'monday', period_number: 1, start_time: '09:00', end_time: '10:00' })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function openEdit(s: Timetable) {
    setEditing(s)
    setForm({ ...s })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.day_of_week) errs.day_of_week = 'Day is required.'
    if (!form.period_number || form.period_number < 1) errs.period_number = 'Period number must be ≥ 1.'
    if (!form.start_time) errs.start_time = 'Start time is required.'
    if (!form.end_time) errs.end_time = 'End time is required.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setSaving(true)
    setError(null)
    const payload = {
      department_id: form.department_id || null,
      section_id: form.section_id || null,
      day_of_week: form.day_of_week,
      period_number: Number(form.period_number ?? 1),
      start_time: form.start_time,
      end_time: form.end_time,
      subject_id: form.subject_id || null,
      faculty_id: form.faculty_id || null,
      room: form.room || null,
    }
    const res = editing
      ? await supabase.from('timetable').update(payload).eq('id', editing.id)
      : await supabase.from('timetable').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDelete(s: Timetable) {
    const subjectName = (s as any).subjects?.name ?? 'this slot'
    const day = s.day_of_week.charAt(0).toUpperCase() + s.day_of_week.slice(1)
    if (!confirm(`Delete ${day} period ${s.period_number} (${subjectName})?`)) return
    await supabase.from('timetable').delete().eq('id', s.id)
    loadData()
  }

  const canWrite = role === 'principal' || role === 'super_admin'

  const filtered = slots.filter(s => {
    if (filterDay !== 'all' && s.day_of_week !== filterDay) return false
    if (filterSection !== 'all' && s.section_id !== filterSection) return false
    return true
  })

  // For grid view: build a map of day → period → slot
  const periodsSet = new Set(slots.map(s => s.period_number))
  const periods = Array.from(periodsSet).sort((a, b) => a - b)
  const gridData: Record<string, Record<number, Timetable | undefined>> = {}
  DAYS.forEach(d => {
    gridData[d] = {}
    periods.forEach(p => {
      gridData[d][p] = filtered.find(s => s.day_of_week === d && s.period_number === p)
    })
  })

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading schedule & timetable…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Class Timetable"
        subtitle="Manage weekly lecture periods, classroom allocations, and faculty rosters"
        icon="⏰"
        accent="cyan"
        action={canWrite ? (
          <button id="timetable-new" className="btn btn-primary" onClick={openNew}>
            <span>+</span> Add Class Slot
          </button>
        ) : undefined}
      />

      <div className="toolbar">
        <div className="toolbar-left">
          <select className="form-select" style={{ width: 160 }} value={filterDay} onChange={e => setFilterDay(e.target.value)}>
            <option value="all">All Days</option>
            {DAYS.map(d => <option key={d} value={d} style={{ textTransform: 'capitalize' }}>{d}</option>)}
          </select>
          <select className="form-select" style={{ width: 190 }} value={filterSection} onChange={e => setFilterSection(e.target.value)}>
            <option value="all">All Sections</option>
            {sections.map(s => <option key={s.id} value={s.id}>{s.name} ({s.academic_year})</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div className="text-sm text-muted font-semibold">{filtered.length} scheduled period{filtered.length !== 1 ? 's' : ''}</div>
          <div style={{ display: 'flex', border: '1px solid var(--border-color)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
            {(['list', 'grid'] as const).map(v => (
              <button
                key={v}
                style={{
                  padding: '6px 14px',
                  background: viewMode === v ? 'var(--primary)' : 'var(--surface)',
                  color: viewMode === v ? '#ffffff' : 'var(--slate-600)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                  transition: 'all 150ms ease',
                }}
                onClick={() => setViewMode(v)}
              >
                {v === 'list' ? '≡ List View' : '⊞ Grid View'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid view */}
      {viewMode === 'grid' && periods.length > 0 && (
        <div className="panel" style={{ overflowX: 'auto', padding: 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--slate-50)' }}>
                <th style={{ padding: '12px 16px', textAlign: 'left', borderBottom: '1px solid var(--border-color)', color: 'var(--slate-600)', fontWeight: 600, width: 80 }}>Period</th>
                {DAYS.map(d => (
                  <th key={d} style={{ padding: '12px 16px', textAlign: 'left', borderBottom: '1px solid var(--border-color)', color: 'var(--slate-600)', fontWeight: 600, textTransform: 'capitalize' }}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {periods.map(p => (
                <tr key={p} style={{ borderBottom: '1px solid var(--slate-100)' }}>
                  <td style={{ padding: '14px 16px', fontWeight: 700, color: 'var(--slate-900)', background: 'var(--slate-50)' }}>Period {p}</td>
                  {DAYS.filter(d => filterDay === 'all' || d === filterDay).map(d => {
                    const slot = gridData[d]?.[p]
                    return (
                      <td key={d} style={{ padding: '12px 14px', verticalAlign: 'top', minWidth: 150 }}>
                        {slot ? (
                          <div style={{ background: 'var(--primary-50)', border: '1px solid var(--primary-100)', borderRadius: 'var(--radius)', padding: '10px 12px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--primary)' }}>{(slot as any).subjects?.name ?? '—'}</div>
                            <div style={{ color: 'var(--slate-600)', fontSize: '12px', marginTop: 3 }}>{(slot as any).faculty?.name ?? ''}</div>
                            <div style={{ color: 'var(--slate-500)', fontSize: '11.5px', marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>{slot.start_time} – {slot.end_time}</div>
                            {slot.room && (
                              <div style={{ marginTop: 4 }}>
                                <span className="badge badge-neutral" style={{ fontSize: '10.5px' }}>🏛️ {slot.room}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--slate-300)', fontSize: '12px' }}>— Free —</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* List view */}
      {viewMode === 'list' && (
        <div className="panel">
          <div className="table-wrapper">
            {filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">⏰</div>
                <div className="empty-state-title">No schedule slots found</div>
                <div className="empty-state-desc">Add a period slot or adjust day/section filters.</div>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Day of Week</th>
                    <th className="num">Period</th>
                    <th>Time Interval</th>
                    <th>Subject</th>
                    <th>Faculty Instructor</th>
                    <th>Room</th>
                    <th>Section</th>
                    {canWrite && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(s => (
                    <tr key={s.id}>
                      <td className="text-sm font-semibold" style={{ textTransform: 'capitalize', color: 'var(--slate-900)' }}>{s.day_of_week}</td>
                      <td className="num text-sm tabular-nums">Period {s.period_number}</td>
                      <td className="text-sm text-muted tabular-nums">{s.start_time} – {s.end_time}</td>
                      <td style={{ fontWeight: 600 }}>{(s as any).subjects?.name ?? '—'}</td>
                      <td className="text-sm">{(s as any).faculty?.name ?? '—'}</td>
                      <td className="text-sm">
                        {s.room ? <span className="badge badge-neutral">{s.room}</span> : '—'}
                      </td>
                      <td className="text-sm text-muted">{(s as any).sections?.name ?? '—'}</td>
                      {canWrite && (
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => openEdit(s)}>Edit</button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleDelete(s)}>Delete</button>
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
      )}

      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{editing ? 'Edit Timetable Slot' : 'Add Class Lecture Slot'}</h2>
                <p className="card-subtitle">Set day, period number, subject, and classroom room</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Day of Week <span className="req">*</span></label>
                <select className="form-select" value={form.day_of_week ?? 'monday'} onChange={e => { setForm(f => ({ ...f, day_of_week: e.target.value as Timetable['day_of_week'] })); setFormErrors(fe => ({ ...fe, day_of_week: undefined })) }}>
                  {DAYS.map(d => <option key={d} value={d} style={{ textTransform: 'capitalize' }}>{d}</option>)}
                </select>
                {formErrors.day_of_week && <span className="form-error">{formErrors.day_of_week}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Period Number (1-8) <span className="req">*</span></label>
                <input type="number" min={1} className="form-input" value={form.period_number ?? 1} onChange={e => { setForm(f => ({ ...f, period_number: Number(e.target.value) })); setFormErrors(fe => ({ ...fe, period_number: undefined })) }} />
                {formErrors.period_number && <span className="form-error">{formErrors.period_number}</span>}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Start Time <span className="req">*</span></label>
                <input type="time" className="form-input" value={form.start_time ?? ''} onChange={e => { setForm(f => ({ ...f, start_time: e.target.value })); setFormErrors(fe => ({ ...fe, start_time: undefined })) }} />
                {formErrors.start_time && <span className="form-error">{formErrors.start_time}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">End Time <span className="req">*</span></label>
                <input type="time" className="form-input" value={form.end_time ?? ''} onChange={e => { setForm(f => ({ ...f, end_time: e.target.value })); setFormErrors(fe => ({ ...fe, end_time: undefined })) }} />
                {formErrors.end_time && <span className="form-error">{formErrors.end_time}</span>}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Subject</label>
                <select className="form-select" value={form.subject_id ?? ''} onChange={e => setForm(f => ({ ...f, subject_id: e.target.value || undefined }))}>
                  <option value="">Select subject</option>
                  {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Faculty Instructor</label>
                <select className="form-select" value={form.faculty_id ?? ''} onChange={e => setForm(f => ({ ...f, faculty_id: e.target.value || undefined }))}>
                  <option value="">Select faculty</option>
                  {facultyList.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Class Section</label>
                <select className="form-select" value={form.section_id ?? ''} onChange={e => setForm(f => ({ ...f, section_id: e.target.value || undefined }))}>
                  <option value="">Select section</option>
                  {sections.map(s => <option key={s.id} value={s.id}>{s.name} ({s.academic_year})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Room / Hall</label>
                <input className="form-input" placeholder="e.g. Hall 301, Lab 2" value={form.room ?? ''} onChange={e => setForm(f => ({ ...f, room: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="timetable-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save Timetable Slot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
