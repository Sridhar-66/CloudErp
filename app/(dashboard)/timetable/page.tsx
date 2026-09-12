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

  if (loading) return <div className="loading">Loading timetable…</div>

  return (
    <>
      <PageHeader
        title="Timetable"
        subtitle="Class schedule by day and period"
        action={canWrite ? (
          <button id="timetable-new" className="btn btn-primary" onClick={openNew}>Add slot</button>
        ) : undefined}
      />

      <div className="toolbar">
        <div className="toolbar-left">
          <select className="form-select" style={{ width: 160 }} value={filterDay} onChange={e => setFilterDay(e.target.value)}>
            <option value="all">All days</option>
            {DAYS.map(d => <option key={d} value={d} style={{ textTransform: 'capitalize' }}>{d}</option>)}
          </select>
          <select className="form-select" style={{ width: 180 }} value={filterSection} onChange={e => setFilterSection(e.target.value)}>
            <option value="all">All sections</option>
            {sections.map(s => <option key={s.id} value={s.id}>{s.name} ({s.academic_year})</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div className="text-sm text-muted">{filtered.length} slot{filtered.length !== 1 ? 's' : ''}</div>
          <div style={{ display: 'flex', border: '1px solid var(--line)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
            {(['list', 'grid'] as const).map(v => (
              <button
                key={v}
                style={{
                  padding: '4px 12px',
                  background: viewMode === v ? 'var(--brass)' : 'var(--paper)',
                  color: viewMode === v ? 'var(--paper)' : 'var(--ink-muted)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 'var(--text-xs)',
                  fontFamily: 'var(--font-body)',
                }}
                onClick={() => setViewMode(v)}
              >
                {v === 'list' ? '≡ List' : '⊞ Grid'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Grid view */}
      {viewMode === 'grid' && periods.length > 0 && (
        <div className="panel" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-xs)' }}>
            <thead>
              <tr>
                <th style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid var(--line)', color: 'var(--ink-muted)', fontWeight: 500 }}>Period</th>
                {DAYS.map(d => (
                  <th key={d} style={{ padding: '8px 12px', textAlign: 'left', borderBottom: '1px solid var(--line)', color: 'var(--ink-muted)', fontWeight: 500, textTransform: 'capitalize' }}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {periods.map(p => (
                <tr key={p}>
                  <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--line)', fontWeight: 600, color: 'var(--ink-muted)' }}>P{p}</td>
                  {DAYS.filter(d => filterDay === 'all' || d === filterDay).map(d => {
                    const slot = gridData[d]?.[p]
                    return (
                      <td key={d} style={{ padding: '8px 12px', borderBottom: '1px solid var(--line)', verticalAlign: 'top', minWidth: 120 }}>
                        {slot ? (
                          <div>
                            <div style={{ fontWeight: 500, color: 'var(--ink)' }}>{(slot as any).subjects?.name ?? '—'}</div>
                            <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>{(slot as any).faculty?.name ?? ''}</div>
                            <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>{slot.start_time} – {slot.end_time}</div>
                            {slot.room && <div style={{ color: 'var(--brass)', marginTop: 2 }}>{slot.room}</div>}
                          </div>
                        ) : <span style={{ color: 'var(--ink-muted)' }}>—</span>}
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
              <div className="empty-state">No timetable entries found.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th className="num">Period</th>
                    <th>Time</th>
                    <th>Subject</th>
                    <th>Faculty</th>
                    <th>Room</th>
                    <th>Section</th>
                    {canWrite && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(s => (
                    <tr key={s.id}>
                      <td className="text-sm" style={{ textTransform: 'capitalize' }}>{s.day_of_week}</td>
                      <td className="num text-sm">{s.period_number}</td>
                      <td className="text-sm text-muted">{s.start_time} – {s.end_time}</td>
                      <td style={{ fontWeight: 500 }}>{(s as any).subjects?.name ?? '—'}</td>
                      <td className="text-sm">{(s as any).faculty?.name ?? '—'}</td>
                      <td className="text-sm text-muted">{s.room ?? '—'}</td>
                      <td className="text-sm">{(s as any).sections?.name ?? '—'}</td>
                      {canWrite && (
                        <td>
                          <div style={{ display: 'flex', gap: 8 }}>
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
              <h2 className="modal-title">{editing ? 'Edit slot' : 'Add timetable slot'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Day *</label>
                <select className="form-select" value={form.day_of_week ?? 'monday'} onChange={e => { setForm(f => ({ ...f, day_of_week: e.target.value as Timetable['day_of_week'] })); setFormErrors(fe => ({ ...fe, day_of_week: undefined })) }}>
                  {DAYS.map(d => <option key={d} value={d} style={{ textTransform: 'capitalize' }}>{d}</option>)}
                </select>
                {formErrors.day_of_week && <span className="form-error">{formErrors.day_of_week}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Period number *</label>
                <input type="number" min={1} className="form-input" value={form.period_number ?? 1} onChange={e => { setForm(f => ({ ...f, period_number: Number(e.target.value) })); setFormErrors(fe => ({ ...fe, period_number: undefined })) }} />
                {formErrors.period_number && <span className="form-error">{formErrors.period_number}</span>}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Start time *</label>
                <input type="time" className="form-input" value={form.start_time ?? ''} onChange={e => { setForm(f => ({ ...f, start_time: e.target.value })); setFormErrors(fe => ({ ...fe, start_time: undefined })) }} />
                {formErrors.start_time && <span className="form-error">{formErrors.start_time}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">End time *</label>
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
                <label className="form-label">Faculty</label>
                <select className="form-select" value={form.faculty_id ?? ''} onChange={e => setForm(f => ({ ...f, faculty_id: e.target.value || undefined }))}>
                  <option value="">Select faculty</option>
                  {facultyList.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Section</label>
                <select className="form-select" value={form.section_id ?? ''} onChange={e => setForm(f => ({ ...f, section_id: e.target.value || undefined }))}>
                  <option value="">Select section</option>
                  {sections.map(s => <option key={s.id} value={s.id}>{s.name} ({s.academic_year})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Room</label>
                <input className="form-input" placeholder="e.g. Room 204" value={form.room ?? ''} onChange={e => setForm(f => ({ ...f, room: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="timetable-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
