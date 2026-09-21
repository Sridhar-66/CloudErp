'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Fee, Student } from '@/lib/types/database.types'

interface StudentRow extends Student {
  section_id: string | null
  sections?: { name: string; academic_year: string; courses?: { name: string } }
}

const FEE_TYPES = ['tuition', 'hostel', 'transport', 'exam', 'misc']

function generateReceiptNumber(): string {
  const d = new Date()
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `RCP-${date}-${rand}`
}

interface FormErrors { student_id?: string; total_due?: string }

export default function FeesPage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [fees, setFees] = useState<Fee[]>([])
  const [students, setStudents] = useState<StudentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [showBulkModal, setShowBulkModal] = useState(false)
  const [showReceipt, setShowReceipt] = useState(false)
  const [receiptFee, setReceiptFee] = useState<Fee | null>(null)
  const [editing, setEditing] = useState<Fee | null>(null)
  const [form, setForm] = useState<Partial<Fee>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [bulkForm, setBulkForm] = useState<{
    section_id: string; fee_type: Fee['fee_type']; total_due: number; academic_year: string; remarks: string
  }>({ section_id: '', fee_type: 'tuition', total_due: 0, academic_year: '', remarks: '' })
  const [saving, setSaving] = useState(false)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bulkError, setBulkError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [showDueOnly, setShowDueOnly] = useState(false)
  const [filterType, setFilterType] = useState('')

  useEffect(() => { loadData() }, [role, profile?.student_id])

  async function loadData() {
    setLoading(true)
    let query = supabase
      .from('fees')
      .select('*, students(name, email)')
      .order('created_at', { ascending: false })

    if (role === 'student' && profile?.student_id) {
      query = query.eq('student_id', profile.student_id)
    }

    const [feesRes, studRes] = await Promise.all([
      query,
      (role === 'principal' || role === 'super_admin')
        ? supabase.from('students')
            .select('id, name, email, section_id, sections(name, academic_year, courses(name))')
            .eq('status', 'active')
        : Promise.resolve({ data: [], error: null }),
    ])

    setFees((feesRes.data ?? []) as Fee[])
    setStudents((studRes.data ?? []) as unknown as StudentRow[])
    if (feesRes.error) setLoadError(`Fees: ${feesRes.error.message}`)
    else if (studRes.error) setLoadError(`Students: ${studRes.error.message}`)
    else setLoadError(null)
    setLoading(false)
  }

  function openNew() {
    setEditing(null)
    setForm({ fee_type: 'tuition', payment_mode: 'cash', total_due: 0, amount_paid: 0 })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function openEdit(f: Fee) {
    setEditing(f)
    setForm({ ...f })
    setFormErrors({})
    setShowModal(true)
    setError(null)
  }

  function openReceipt(f: Fee) {
    setReceiptFee(f)
    setShowReceipt(true)
  }

  function openBulk() {
    setBulkForm({ section_id: '', fee_type: 'tuition', total_due: 0, academic_year: '', remarks: '' })
    setBulkError(classOptions.length === 0 ? 'No active students loaded.' : null)
    setShowBulkModal(true)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.student_id) errs.student_id = 'Student is required.'
    if (!form.total_due || Number(form.total_due) <= 0) errs.total_due = 'Total due must be greater than 0.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setSaving(true)
    setError(null)
    const receiptNum = form.receipt_number?.trim() || generateReceiptNumber()
    const payload = {
      student_id: form.student_id,
      fee_type: form.fee_type,
      total_due: Number(form.total_due ?? 0),
      amount_paid: Number(form.amount_paid ?? 0),
      payment_date: form.payment_date || null,
      payment_mode: 'cash',
      receipt_number: receiptNum,
      remarks: form.remarks || null,
      academic_year: form.academic_year || null,
    }
    const res = editing
      ? await supabase.from('fees').update(payload).eq('id', editing.id)
      : await supabase.from('fees').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDelete(f: Fee) {
    const name = f.students?.name ?? 'this student'
    if (!confirm(`Delete ${f.fee_type} fee record for ${name}? This action cannot be undone.`)) return
    const res = await supabase.from('fees').delete().eq('id', f.id)
    if (res.error) { setError(res.error.message); return }
    loadData()
  }

  // Bulk class options
  const classMap = new Map<string, { name: string; academic_year: string; course: string; student_count: number }>()
  students.forEach(s => {
    if (!s.section_id || !s.sections) return
    const existing = classMap.get(s.section_id)
    if (existing) existing.student_count += 1
    else classMap.set(s.section_id, { name: s.sections.name, academic_year: s.sections.academic_year, course: s.sections.courses?.name ?? '', student_count: 1 })
  })
  const classOptions = Array.from(classMap.entries())
    .map(([section_id, c]) => ({ section_id, ...c }))
    .sort((a, b) => `${a.course} ${a.name}`.localeCompare(`${b.course} ${b.name}`))
  const selectedClass = classOptions.find(c => c.section_id === bulkForm.section_id)

  async function handleBulkSave() {
    if (!canWrite) return
    const option = classOptions.find(c => c.section_id === bulkForm.section_id)
    const targetStudents = students.filter(s => s.section_id === bulkForm.section_id)
    if (!option || targetStudents.length === 0) { setBulkError('No active students found in the selected class.'); return }
    const amount = Number(bulkForm.total_due)
    const className = `${option.course} ${option.name}`.trim()
    if (!confirm(`This will add a ₹${amount.toLocaleString()} ${bulkForm.fee_type} fee for ${targetStudents.length} students in ${className} — continue?`)) return
    setBulkSaving(true)
    setBulkError(null)
    const rows = targetStudents.map(s => ({
      student_id: s.id,
      fee_type: bulkForm.fee_type,
      total_due: amount,
      amount_paid: 0,
      payment_mode: 'cash',
      receipt_number: generateReceiptNumber(),
      academic_year: bulkForm.academic_year || null,
      remarks: bulkForm.remarks || null,
    }))
    const res = await supabase.from('fees').insert(rows)
    if (res.error) { setBulkError(res.error.message); setBulkSaving(false); return }
    setShowBulkModal(false)
    loadData()
    setBulkSaving(false)
  }

  // Stats
  const totals = fees.reduce(
    (acc, f) => ({ due: acc.due + Number(f.total_due), paid: acc.paid + Number(f.amount_paid), balance: acc.balance + Number(f.balance) }),
    { due: 0, paid: 0, balance: 0 }
  )
  const studentFeeOverview = fees.reduce(
    (acc, f) => ({ due: acc.due + Number(f.total_due), paid: acc.paid + Number(f.amount_paid), balance: acc.balance + Number(f.balance), records: acc.records + 1 }),
    { due: 0, paid: 0, balance: 0, records: 0 }
  )
  const studentBalances = new Map<string, number>()
  fees.forEach(f => { studentBalances.set(f.student_id, (studentBalances.get(f.student_id) ?? 0) + Number(f.balance)) })
  const fullyPaidCount = Array.from(studentBalances.values()).filter(b => b <= 0).length
  const pendingCount = studentBalances.size - fullyPaidCount
  const byType = FEE_TYPES
    .map(t => ({ type: t, due: fees.filter(f => f.fee_type === t).reduce((s, f) => s + Number(f.total_due), 0), paid: fees.filter(f => f.fee_type === t).reduce((s, f) => s + Number(f.amount_paid), 0) }))
    .filter(t => t.due !== 0 || t.paid !== 0)

  // Display filters
  const filteredFees = fees.filter(f => {
    if (showDueOnly && Number(f.balance) <= 0) return false
    if (filterType && f.fee_type !== filterType) return false
    return true
  })

  const canWrite = role === 'principal' || role === 'super_admin'
  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading fee records…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Fees & Payments"
        subtitle="Manage student fee allocations, cash collections, and balance records"
        icon="💳"
        accent="orange"
        action={canWrite ? (
          <div style={{ display: 'flex', gap: 10 }}>
            <button id="fee-new" className="btn btn-primary" onClick={openNew}>
              <span>+</span> Record Payment
            </button>
            <button id="fee-bulk" className="btn btn-secondary" onClick={openBulk}>
              Bulk Allocate by Class
            </button>
          </div>
        ) : undefined}
      />

      {loadError && (
        <div className="auth-error" style={{ marginBottom: 20 }} role="alert">
          Couldn't load fee data: {loadError}
        </div>
      )}

      {/* Student overview */}
      {role === 'student' && fees.length > 0 && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Total Fee Due</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-blue-bg)', color: 'var(--chip-blue-text)' }}>
                📋
              </div>
            </div>
            <div className="stat-value">₹{studentFeeOverview.due.toLocaleString()}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Total Paid</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-emerald-bg)', color: 'var(--chip-emerald-text)' }}>
                ✅
              </div>
            </div>
            <div className="stat-value" style={{ color: 'var(--success-text)' }}>₹{studentFeeOverview.paid.toLocaleString()}</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Outstanding Balance</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-rose-bg)', color: 'var(--chip-rose-text)' }}>
                ⚠️
              </div>
            </div>
            <div className="stat-value" style={{ color: studentFeeOverview.balance > 0 ? 'var(--danger-text)' : 'var(--success-text)' }}>
              ₹{studentFeeOverview.balance.toLocaleString()}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Fee Invoices</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-orange-bg)', color: 'var(--chip-orange-text)' }}>
                💳
              </div>
            </div>
            <div className="stat-value">{studentFeeOverview.records}</div>
          </div>
        </div>
      )}

      {/* Admin overview */}
      {(role === 'principal' || role === 'super_admin') && (
        <div className="panel" style={{ marginBottom: 24 }}>
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Institutional Collection Overview</h2>
              <p className="card-subtitle">Aggregated fee receivables, collections, and defaulter status</p>
            </div>
          </div>
          <div className="stats-grid" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Total Fees Due</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-blue-bg)', color: 'var(--chip-blue-text)' }}>
                  🏛️
                </div>
              </div>
              <div className="stat-value">₹{totals.due.toLocaleString()}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Total Collected</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-emerald-bg)', color: 'var(--chip-emerald-text)' }}>
                  💵
                </div>
              </div>
              <div className="stat-value" style={{ color: 'var(--success-text)' }}>₹{totals.paid.toLocaleString()}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Outstanding Ledger</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-rose-bg)', color: 'var(--chip-rose-text)' }}>
                  📉
                </div>
              </div>
              <div className="stat-value" style={{ color: totals.balance > 0 ? 'var(--danger-text)' : 'var(--success-text)' }}>
                ₹{totals.balance.toLocaleString()}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Students Fully Paid</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-emerald-bg)', color: 'var(--chip-emerald-text)' }}>
                  🎓
                </div>
              </div>
              <div className="stat-value" style={{ color: 'var(--success-text)' }}>{fullyPaidCount}</div>
            </div>
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Students Pending</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-amber-bg)', color: 'var(--chip-amber-text)' }}>
                  ⏳
                </div>
              </div>
              <div className="stat-value" style={{ color: pendingCount > 0 ? 'var(--warning-text)' : 'var(--success-text)' }}>
                {pendingCount}
              </div>
            </div>
          </div>

          {byType.length > 0 && (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fee Category</th>
                    <th className="num">Due Amount</th>
                    <th className="num">Collected</th>
                    <th className="num">Balance Remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {byType.map(t => (
                    <tr key={t.type}>
                      <td className="text-sm" style={{ textTransform: 'capitalize', fontWeight: 600, color: 'var(--slate-800)' }}>{t.type}</td>
                      <td className="num text-sm">₹{t.due.toLocaleString()}</td>
                      <td className="num text-sm" style={{ color: 'var(--success-text)', fontWeight: 600 }}>₹{t.paid.toLocaleString()}</td>
                      <td className="num text-sm" style={{ color: (t.due - t.paid) > 0 ? 'var(--danger-text)' : 'var(--success-text)', fontWeight: 600 }}>
                        ₹{(t.due - t.paid).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Filter toolbar */}
      <div className="toolbar">
        <div className="toolbar-left">
          <select className="form-select" style={{ width: 180 }} value={filterType} onChange={e => setFilterType(e.target.value)}>
            <option value="">All Fee Types</option>
            {FEE_TYPES.map(t => <option key={t} value={t} style={{ textTransform: 'capitalize' }}>{t}</option>)}
          </select>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', color: 'var(--slate-700)', cursor: 'pointer', fontWeight: 500 }}>
            <input type="checkbox" checked={showDueOnly} onChange={e => setShowDueOnly(e.target.checked)} />
            Show only with balance due
          </label>
        </div>
        <div className="text-sm text-muted font-semibold">{filteredFees.length} record{filteredFees.length !== 1 ? 's' : ''}</div>
      </div>

      <div className="panel">
        <div className="table-wrapper">
          {filteredFees.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">💳</div>
              <div className="empty-state-title">{showDueOnly ? 'No outstanding balances' : 'No fee records found'}</div>
              <div className="empty-state-desc">All fee dues have been settled or no entries match your search filter.</div>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student Details</th>
                  <th>Fee Type</th>
                  <th>Academic Year</th>
                  <th className="num">Total Due</th>
                  <th className="num">Amount Paid</th>
                  <th className="num">Balance</th>
                  <th>Receipt</th>
                  {canWrite && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredFees.map(f => (
                  <tr key={f.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{f.students?.name ?? '—'}</div>
                      <div className="text-xs text-muted">{f.students?.email ?? ''}</div>
                    </td>
                    <td className="text-sm" style={{ textTransform: 'capitalize' }}>
                      <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>{f.fee_type}</span>
                    </td>
                    <td className="text-sm text-muted tabular-nums">{f.academic_year ?? '—'}</td>
                    <td className="num text-sm">₹{Number(f.total_due).toLocaleString()}</td>
                    <td className="num text-sm" style={{ color: 'var(--success-text)', fontWeight: 600 }}>₹{Number(f.amount_paid).toLocaleString()}</td>
                    <td className="num text-sm" style={{ color: Number(f.balance) > 0 ? 'var(--danger-text)' : 'var(--success-text)', fontWeight: 600 }}>
                      ₹{Number(f.balance).toLocaleString()}
                    </td>
                    <td>
                      <button className="btn btn-secondary btn-sm" onClick={() => openReceipt(f)}>
                        🧾 View Receipt
                      </button>
                    </td>
                    {canWrite && (
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => openEdit(f)}>Edit</button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(f)}>Delete</button>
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

      {/* Add/edit fee modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{editing ? 'Edit Fee Record' : 'Record Fee Payment'}</h2>
                <p className="card-subtitle">Allocate fee charges and record cash transaction amounts</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}

            <div className="form-group">
              <label className="form-label">Student <span className="req">*</span></label>
              <select className="form-select" value={form.student_id ?? ''} onChange={e => { setForm(f => ({ ...f, student_id: e.target.value })); setFormErrors(fe => ({ ...fe, student_id: undefined })) }}>
                <option value="">Select student</option>
                {students.map(s => <option key={s.id} value={s.id}>{s.name} — {s.email}</option>)}
              </select>
              {formErrors.student_id && <span className="form-error">{formErrors.student_id}</span>}
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Fee Type <span className="req">*</span></label>
                <select className="form-select" value={form.fee_type ?? 'tuition'} onChange={e => setForm(f => ({ ...f, fee_type: e.target.value as Fee['fee_type'] }))}>
                  {FEE_TYPES.map(t => <option key={t} value={t} style={{ textTransform: 'capitalize' }}>{t}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Academic Year</label>
                <input className="form-input" placeholder="2025-26" value={form.academic_year ?? ''} onChange={e => setForm(f => ({ ...f, academic_year: e.target.value }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Total Due (₹) <span className="req">*</span></label>
                <input type="number" className="form-input" value={form.total_due ?? ''} onChange={e => { setForm(f => ({ ...f, total_due: Number(e.target.value) })); setFormErrors(fe => ({ ...fe, total_due: undefined })) }} />
                {formErrors.total_due && <span className="form-error">{formErrors.total_due}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Amount Paid (₹)</label>
                <input type="number" className="form-input" value={form.amount_paid ?? ''} onChange={e => setForm(f => ({ ...f, amount_paid: Number(e.target.value) }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Payment Date</label>
                <input type="date" className="form-input" value={form.payment_date ?? ''} onChange={e => setForm(f => ({ ...f, payment_date: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Receipt Number (Auto-generated if blank)</label>
                <input className="form-input" placeholder="RCP-YYYYMMDD-XXXX" value={form.receipt_number ?? ''} onChange={e => setForm(f => ({ ...f, receipt_number: e.target.value }))} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Remarks / Fee Waiver Details</label>
              <textarea className="form-textarea" placeholder="Optional comments regarding scholarship, concession, or bank reference…" value={form.remarks ?? ''} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} />
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="fee-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Record Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk add modal */}
      {showBulkModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowBulkModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Bulk Fee Allocation by Class</h2>
                <p className="card-subtitle">Apply a recurring fee invoice to all students enrolled in a class</p>
              </div>
              <button className="modal-close" onClick={() => setShowBulkModal(false)}>✕</button>
            </div>
            {bulkError && <div className="auth-error">{bulkError}</div>}
            <div className="form-group">
              <label className="form-label">Class / Section <span className="req">*</span></label>
              <select className="form-select" value={bulkForm.section_id} onChange={e => setBulkForm(f => ({ ...f, section_id: e.target.value }))}>
                <option value="">Select class</option>
                {classOptions.map(c => (
                  <option key={c.section_id} value={c.section_id}>
                    {`${[c.course, c.name].filter(Boolean).join(' ')} — ${c.academic_year || '—'} (${c.student_count} students)`}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Fee Category <span className="req">*</span></label>
                <select className="form-select" value={bulkForm.fee_type} onChange={e => setBulkForm(f => ({ ...f, fee_type: e.target.value as Fee['fee_type'] }))}>
                  {FEE_TYPES.map(t => <option key={t} value={t} style={{ textTransform: 'capitalize' }}>{t}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Academic Year</label>
                <input className="form-input" placeholder="2025-26" value={bulkForm.academic_year} onChange={e => setBulkForm(f => ({ ...f, academic_year: e.target.value }))} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Amount Due per Student (₹) <span className="req">*</span></label>
              <input type="number" className="form-input" value={bulkForm.total_due} onChange={e => setBulkForm(f => ({ ...f, total_due: Number(e.target.value) }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Remarks</label>
              <textarea className="form-textarea" placeholder="Batch fee notice details…" value={bulkForm.remarks} onChange={e => setBulkForm(f => ({ ...f, remarks: e.target.value }))} />
            </div>
            <p className="text-sm text-muted" style={{ marginTop: 12 }}>
              {selectedClass
                ? `Will create a ₹${Number(bulkForm.total_due || 0).toLocaleString()} fee invoice for ${selectedClass.student_count} active students with ₹0 initial paid amount.`
                : 'Select a class to add the same fee for every active student in it.'}
            </p>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowBulkModal(false)}>Cancel</button>
              <button id="fee-bulk-save" className="btn btn-primary" onClick={handleBulkSave} disabled={bulkSaving || !bulkForm.section_id}>
                {bulkSaving ? 'Adding…' : 'Allocate for All Students'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt modal */}
      {showReceipt && receiptFee && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowReceipt(false) }}>
          <div className="modal" style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Official Fee Receipt</h2>
                <p className="card-subtitle">Verified transaction record</p>
              </div>
              <button className="modal-close" onClick={() => setShowReceipt(false)}>✕</button>
            </div>
            <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                🖨️ Print / Save as PDF
              </button>
            </div>
            <div style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius)', padding: 24, background: 'var(--slate-50)' }}>
              <div style={{ textAlign: 'center', marginBottom: 20 }}>
                <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--primary)' }}>College ERP Cloud</div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'var(--slate-900)' }}>Fee Payment Receipt</div>
              </div>
              <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '0 0 16px 0' }} />
              <table style={{ width: '100%', fontSize: 'var(--text-sm)', borderCollapse: 'collapse' }}>
                <tbody>
                  {[
                    ['Receipt No.', receiptFee.receipt_number ?? '—'],
                    ['Student Name', receiptFee.students?.name ?? '—'],
                    ['Email', receiptFee.students?.email ?? '—'],
                    ['Fee Category', receiptFee.fee_type],
                    ['Academic Year', receiptFee.academic_year ?? '—'],
                    ['Total Invoiced', `₹${Number(receiptFee.total_due).toLocaleString()}`],
                    ['Amount Paid', `₹${Number(receiptFee.amount_paid).toLocaleString()}`],
                    ['Balance Due', `₹${Number(receiptFee.balance).toLocaleString()}`],
                    ['Payment Date', receiptFee.payment_date ?? '—'],
                    ['Payment Mode', receiptFee.payment_mode],
                    ['Remarks', receiptFee.remarks ?? '—'],
                  ].map(([label, value]) => (
                    <tr key={label} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px 0', color: 'var(--slate-500)', width: '40%' }}>{label}</td>
                      <td style={{ padding: '8px 0', fontWeight: label === 'Amount Paid' ? 700 : 500, textTransform: label === 'Fee Category' || label === 'Payment Mode' ? 'capitalize' : 'none', color: label === 'Balance Due' && Number(receiptFee.balance) > 0 ? 'var(--danger-text)' : 'inherit' }}>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowReceipt(false)}>Close Receipt</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
