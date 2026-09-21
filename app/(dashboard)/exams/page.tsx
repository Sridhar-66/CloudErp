'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Exam, Student, Subject } from '@/lib/types/database.types'

const EXAM_TYPES = ['midterm', 'final', 'assignment', 'quiz']

function computeGrade(marks: number, max: number): string {
  const pct = (marks / max) * 100
  if (pct >= 90) return 'O'
  if (pct >= 80) return 'A+'
  if (pct >= 70) return 'A'
  if (pct >= 60) return 'B+'
  if (pct >= 50) return 'B'
  if (pct >= 40) return 'C'
  return 'F'
}

interface FormErrors { student_id?: string; marks?: string }

export default function ExamsPage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [records, setRecords] = useState<Exam[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Exam | null>(null)
  const [form, setForm] = useState<Partial<Exam>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Grade card
  const [gradeCardStudent, setGradeCardStudent] = useState<Student | null>(null)
  const [showGradeCard, setShowGradeCard] = useState(false)

  // Filters
  const [filterSubject, setFilterSubject] = useState('')
  const [filterType, setFilterType] = useState('')

  useEffect(() => {
    if (!role) return
    loadData()
  }, [role, profile])

  async function loadData() {
    setLoading(true)
    let query = supabase
      .from('exams')
      .select('*, students(name), subjects(name)')
      .order('exam_date', { ascending: false })
      .limit(300)

    if (role === 'student' && profile?.student_id) {
      query = query.eq('student_id', profile.student_id)
    } else if (role === 'faculty' && profile?.faculty_id) {
      query = query.eq('entered_by', profile.faculty_id)
    }

    const [examRes, studRes, subjRes] = await Promise.all([
      query,
      (role !== 'student')
        ? supabase.from('students').select('id, name').eq('status', 'active').limit(200)
        : Promise.resolve({ data: [] }),
      supabase.from('subjects').select('id, name, code'),
    ])

    setRecords((examRes.data ?? []) as Exam[])
    setStudents((studRes.data ?? []) as Student[])
    setSubjects((subjRes.data ?? []) as Subject[])
    setLoading(false)
  }

  function openNew() {
    setEditing(null)
    setForm({ exam_type: 'midterm', max_marks: 100, exam_date: new Date().toISOString().slice(0, 10) })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function openEdit(e: Exam) {
    setEditing(e)
    setForm({ ...e })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.student_id) errs.student_id = 'Student is required.'
    const marks = Number(form.marks_obtained ?? 0)
    const max = Number(form.max_marks ?? 100)
    if (marks < 0 || marks > max) errs.marks = `Marks must be between 0 and ${max}.`
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setSaving(true)
    setError(null)
    const marks = Number(form.marks_obtained ?? 0)
    const max = Number(form.max_marks ?? 100)
    const payload = {
      student_id: form.student_id,
      subject_id: form.subject_id || null,
      exam_type: form.exam_type,
      marks_obtained: marks,
      max_marks: max,
      grade: form.grade || computeGrade(marks, max),
      remarks: form.remarks || null,
      entered_by: profile?.faculty_id ?? null,
      exam_date: form.exam_date || null,
    }
    const res = editing
      ? await supabase.from('exams').update(payload).eq('id', editing.id)
      : await supabase.from('exams').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDelete(r: Exam) {
    const studentName = (r as any).students?.name ?? 'this student'
    const subjectName = (r as any).subjects?.name ?? 'this subject'
    if (!confirm(`Delete ${r.exam_type} record for ${studentName} in ${subjectName}?`)) return
    await supabase.from('exams').delete().eq('id', r.id)
    loadData()
  }

  function openGradeCard(studentId: string) {
    const s = students.find(st => st.id === studentId)
    setGradeCardStudent(s ?? null)
    setShowGradeCard(true)
  }

  const canWrite = role === 'faculty' || role === 'principal' || role === 'super_admin'

  const filtered = records.filter(r => {
    if (filterSubject && r.subject_id !== filterSubject) return false
    if (filterType && r.exam_type !== filterType) return false
    return true
  })

  const gradeCardRecords = gradeCardStudent
    ? records.filter(r => r.student_id === gradeCardStudent.id)
    : []

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading examination records…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Examinations & Grades"
        subtitle="Manage semester assessments, midterm results, and student academic transcripts"
        icon="📝"
        accent="rose"
        action={canWrite && role !== 'principal' ? (
          <button id="exam-new" className="btn btn-primary" onClick={openNew}>
            <span>+</span> Record Student Grade
          </button>
        ) : undefined}
      />

      {/* Filters */}
      <div className="toolbar">
        <div className="toolbar-left">
          <select className="form-select" style={{ width: 190 }} value={filterSubject} onChange={e => setFilterSubject(e.target.value)}>
            <option value="">All Subjects</option>
            {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="form-select" style={{ width: 170 }} value={filterType} onChange={e => setFilterType(e.target.value)}>
            <option value="">All Exam Types</option>
            {EXAM_TYPES.map(t => <option key={t} value={t} style={{ textTransform: 'capitalize' }}>{t}</option>)}
          </select>
          {(filterSubject || filterType) && (
            <button className="btn btn-secondary btn-sm" onClick={() => { setFilterSubject(''); setFilterType('') }}>Clear Filters</button>
          )}
        </div>
        <div className="text-sm text-muted font-semibold">{filtered.length} grade entry{filtered.length !== 1 ? 'ies' : ''}</div>
      </div>

      <div className="panel">
        <div className="table-wrapper">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📝</div>
              <div className="empty-state-title">No examination records found</div>
              <div className="empty-state-desc">Enter a new grade entry or adjust your filters above.</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  {role !== 'student' && <th>Student Name</th>}
                  <th>Subject</th>
                  <th>Exam Type</th>
                  <th>Assessment Date</th>
                  <th className="num">Marks</th>
                  <th className="num">Max</th>
                  <th className="num">%</th>
                  <th>Grade</th>
                  {canWrite && role !== 'principal' && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => {
                  const pct = Math.round((r.marks_obtained / r.max_marks) * 100)
                  const grade = r.grade ?? computeGrade(r.marks_obtained, r.max_marks)
                  let gradeBadgeClass = 'badge-success'
                  if (grade === 'F') gradeBadgeClass = 'badge-danger'
                  else if (grade === 'C' || grade === 'B') gradeBadgeClass = 'badge-warning'

                  return (
                    <tr key={r.id}>
                      {role !== 'student' && (
                        <td>
                          <button
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: 600,
                              color: 'var(--primary)',
                              fontSize: '13.5px',
                              padding: 0,
                              textAlign: 'left',
                            }}
                            onClick={() => openGradeCard(r.student_id)}
                            title="View complete grade card"
                          >
                            {(r as any).students?.name ?? '—'}
                          </button>
                        </td>
                      )}
                      <td className="text-sm">{(r as any).subjects?.name ?? '—'}</td>
                      <td className="text-sm">
                        <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                          {r.exam_type}
                        </span>
                      </td>
                      <td className="text-sm text-muted tabular-nums">{r.exam_date ?? '—'}</td>
                      <td className="num tabular-nums" style={{ fontWeight: 600 }}>{r.marks_obtained}</td>
                      <td className="num text-muted tabular-nums">{r.max_marks}</td>
                      <td className="num tabular-nums" style={{ color: pct < 40 ? 'var(--danger-text)' : pct >= 75 ? 'var(--success-text)' : 'inherit', fontWeight: 600 }}>
                        {pct}%
                      </td>
                      <td>
                        <span className={`badge ${gradeBadgeClass}`}>{grade}</span>
                      </td>
                      {canWrite && role !== 'principal' && (
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => openEdit(r)}>Edit</button>
                            <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r)}>Delete</button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / edit modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{editing ? 'Edit Student Grade' : 'Record Assessment Grade'}</h2>
                <p className="card-subtitle">Enter student score and performance metrics</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Student <span className="req">*</span></label>
                <select className="form-select" value={form.student_id ?? ''} onChange={e => { setForm(f => ({ ...f, student_id: e.target.value })); setFormErrors(fe => ({ ...fe, student_id: undefined })) }}>
                  <option value="">Select student</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {formErrors.student_id && <span className="form-error">{formErrors.student_id}</span>}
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
                <label className="form-label">Exam Type <span className="req">*</span></label>
                <select className="form-select" value={form.exam_type ?? 'midterm'} onChange={e => setForm(f => ({ ...f, exam_type: e.target.value as Exam['exam_type'] }))}>
                  {EXAM_TYPES.map(t => <option key={t} value={t} style={{ textTransform: 'capitalize' }}>{t}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Assessment Date</label>
                <input type="date" className="form-input" value={form.exam_date ?? ''} onChange={e => setForm(f => ({ ...f, exam_date: e.target.value }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Marks Obtained <span className="req">*</span></label>
                <input type="number" className="form-input" value={form.marks_obtained ?? ''} onChange={e => { setForm(f => ({ ...f, marks_obtained: Number(e.target.value) })); setFormErrors(fe => ({ ...fe, marks: undefined })) }} />
                {formErrors.marks && <span className="form-error">{formErrors.marks}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Maximum Marks</label>
                <input type="number" className="form-input" value={form.max_marks ?? 100} onChange={e => setForm(f => ({ ...f, max_marks: Number(e.target.value) }))} />
              </div>
            </div>
            {form.marks_obtained !== undefined && form.max_marks !== undefined && (
              <div style={{ padding: '8px 12px', background: 'var(--slate-50)', borderRadius: 'var(--radius)', border: '1px solid var(--border-color)', marginBottom: 16, fontSize: '13px', color: 'var(--slate-600)' }}>
                Computed Grade: <strong style={{ color: 'var(--primary)' }}>{computeGrade(Number(form.marks_obtained), Number(form.max_marks))}</strong>
                {' '}({Math.round((Number(form.marks_obtained) / Number(form.max_marks)) * 100)}%)
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Grade Override (Optional)</label>
              <input className="form-input" placeholder="Leave blank to use computed grade" value={form.grade ?? ''} onChange={e => setForm(f => ({ ...f, grade: e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Remarks / Evaluator Feedback</label>
              <textarea className="form-textarea" placeholder="Optional comments on paper quality or improvement areas…" value={form.remarks ?? ''} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="exam-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save Grade'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Grade card modal */}
      {showGradeCard && gradeCardStudent && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowGradeCard(false) }}>
          <div className="modal" style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Student Academic Transcript</h2>
                <p className="card-subtitle">{gradeCardStudent.name} — Comprehensive assessment ledger</p>
              </div>
              <button className="modal-close" onClick={() => setShowGradeCard(false)}>✕</button>
            </div>
            <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                🖨️ Print Transcript
              </button>
            </div>
            {gradeCardRecords.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-title">No exam entries on file</div>
                <div className="empty-state-desc">This student has not yet been assigned any test scores.</div>
              </div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Exam Type</th>
                      <th>Date</th>
                      <th className="num">Marks</th>
                      <th className="num">Max</th>
                      <th className="num">%</th>
                      <th>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gradeCardRecords.map(r => {
                      const pct = Math.round((r.marks_obtained / r.max_marks) * 100)
                      const grade = r.grade ?? computeGrade(r.marks_obtained, r.max_marks)
                      let gradeBadgeClass = 'badge-success'
                      if (grade === 'F') gradeBadgeClass = 'badge-danger'
                      else if (grade === 'C' || grade === 'B') gradeBadgeClass = 'badge-warning'

                      return (
                        <tr key={r.id}>
                          <td className="text-sm font-semibold">{(r as any).subjects?.name ?? '—'}</td>
                          <td className="text-sm" style={{ textTransform: 'capitalize' }}>{r.exam_type}</td>
                          <td className="text-sm text-muted tabular-nums">{r.exam_date ?? '—'}</td>
                          <td className="num tabular-nums">{r.marks_obtained}</td>
                          <td className="num text-muted tabular-nums">{r.max_marks}</td>
                          <td className="num tabular-nums">{pct}%</td>
                          <td><span className={`badge ${gradeBadgeClass}`}>{grade}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowGradeCard(false)}>Close Transcript</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
