'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Payroll, Faculty, Staff } from '@/lib/types/database.types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

interface FormErrors { person_id?: string; base_salary?: string }

export default function HRPayrollPage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [tab, setTab] = useState<'staff' | 'payroll'>('staff')
  const [records, setRecords] = useState<Payroll[]>([])
  const [faculty, setFaculty] = useState<Faculty[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Payroll | null>(null)
  const [form, setForm] = useState<Partial<Payroll>>({})
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [personNames, setPersonNames] = useState<Record<string, string>>({})

  // Payslip view
  const [showPayslip, setShowPayslip] = useState(false)
  const [payslipRecord, setPayslipRecord] = useState<Payroll | null>(null)

  // Filter
  const [filterStaffType, setFilterStaffType] = useState('')
  const [filterPayStatus, setFilterPayStatus] = useState('')

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    let query = supabase
      .from('payroll')
      .select('*')
      .order('year', { ascending: false })
      .order('month', { ascending: false })

    if (role === 'faculty' && profile?.faculty_id) {
      query = query.eq('staff_type', 'faculty').eq('person_id', profile.faculty_id)
    }

    const [payRes, facRes, stafRes] = await Promise.all([
      query,
      supabase.from('faculty').select('id, name, email, designation, joining_date, status, department_id').order('name'),
      supabase.from('staff').select('id, name, email, designation, joining_date, status, department_id').order('name'),
    ])

    setRecords((payRes.data ?? []) as Payroll[])
    setFaculty((facRes.data ?? []) as Faculty[])
    setStaff((stafRes.data ?? []) as Staff[])

    const names: Record<string, string> = {}
    ;(facRes.data ?? []).forEach((f: any) => { names[f.id] = f.name })
    ;(stafRes.data ?? []).forEach((s: any) => { names[s.id] = s.name })
    setPersonNames(names)
    setLoading(false)
  }

  function validate(): boolean {
    const errs: FormErrors = {}
    if (!form.person_id) errs.person_id = 'Select a person.'
    if (!form.base_salary || Number(form.base_salary) <= 0) errs.base_salary = 'Base salary must be greater than 0.'
    setFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    if (!validate()) return
    setSaving(true)
    setError(null)
    const base = Number(form.base_salary ?? 0)
    const ded = Number(form.deductions ?? 0)
    const payload = {
      staff_type: form.staff_type,
      person_id: form.person_id,
      month: Number(form.month),
      year: Number(form.year),
      base_salary: base,
      deductions: ded,
      net_pay: base - ded,
      payment_status: form.payment_status ?? 'pending',
      payment_date: form.payment_date || null,
    }
    const res = editing
      ? await supabase.from('payroll').update(payload).eq('id', editing.id)
      : await supabase.from('payroll').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDelete(r: Payroll) {
    const name = personNames[r.person_id] ?? 'this person'
    if (!confirm(`Delete ${MONTHS[r.month - 1]} ${r.year} payroll record for ${name}?`)) return
    await supabase.from('payroll').delete().eq('id', r.id)
    loadData()
  }

  const canWrite = role === 'principal' || role === 'super_admin'
  const currentMonth = new Date().getMonth() + 1
  const currentYear = new Date().getFullYear()

  const filteredPayroll = records.filter(r => {
    if (filterStaffType && r.staff_type !== filterStaffType) return false
    if (filterPayStatus && r.payment_status !== filterPayStatus) return false
    return true
  })

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading human resources & payroll…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="HR & Payroll"
        subtitle="Manage faculty directories, administrative staff records, and compensation payrolls"
        icon="💼"
        accent="sky"
        action={canWrite && tab === 'payroll' ? (
          <button id="payroll-new" className="btn btn-primary" onClick={() => {
            setEditing(null)
            setForm({ staff_type: 'faculty', month: currentMonth, year: currentYear, payment_status: 'pending', deductions: 0 })
            setFormErrors({})
            setShowModal(true)
            setError(null)
          }}>
            <span>+</span> Add Payroll Record
          </button>
        ) : undefined}
      />

      {/* Tabs */}
      <div className="tabs-container">
        {(['staff', 'payroll'] as const).map(t => (
          <button
            key={t}
            className={`tab-btn${tab === t ? ' active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'staff' ? 'Staff Directory' : 'Salary & Payroll Ledger'}
          </button>
        ))}
      </div>

      {/* ── Staff directory tab ── */}
      {tab === 'staff' && (
        <>
          <div style={{ marginBottom: 24 }}>
            <div className="section-title">Teaching Faculty Members</div>
            <div className="panel">
              <div className="table-wrapper">
                {faculty.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-title">No faculty records found</div>
                  </div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Faculty Name</th>
                        <th>Email Address</th>
                        <th>Designation</th>
                        <th>Date of Joining</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {faculty.map(f => (
                        <tr key={f.id}>
                          <td>
                            <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{f.name}</div>
                          </td>
                          <td className="text-sm text-muted">{f.email}</td>
                          <td className="text-sm font-semibold">{f.designation ?? '—'}</td>
                          <td className="text-sm text-muted tabular-nums">{f.joining_date ?? '—'}</td>
                          <td>
                            <span className={`badge ${f.status === 'active' ? 'badge-success' : 'badge-neutral'}`}>
                              {f.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>

          <div>
            <div className="section-title">Administrative & Support Staff</div>
            <div className="panel">
              <div className="table-wrapper">
                {staff.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-state-title">No staff records found</div>
                  </div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Staff Member</th>
                        <th>Email Address</th>
                        <th>Role / Designation</th>
                        <th>Date of Joining</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staff.map(s => (
                        <tr key={s.id}>
                          <td>
                            <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{s.name}</div>
                          </td>
                          <td className="text-sm text-muted">{s.email}</td>
                          <td className="text-sm font-semibold">{s.designation ?? '—'}</td>
                          <td className="text-sm text-muted tabular-nums">{s.joining_date ?? '—'}</td>
                          <td>
                            <span className={`badge ${s.status === 'active' ? 'badge-success' : 'badge-neutral'}`}>
                              {s.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── Payroll tab ── */}
      {tab === 'payroll' && (
        <>
          <div className="toolbar">
            <div className="toolbar-left">
              <select className="form-select" style={{ width: 160 }} value={filterStaffType} onChange={e => setFilterStaffType(e.target.value)}>
                <option value="">All Staff Roles</option>
                <option value="faculty">Faculty</option>
                <option value="staff">Staff</option>
              </select>
              <select className="form-select" style={{ width: 160 }} value={filterPayStatus} onChange={e => setFilterPayStatus(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <div className="text-sm text-muted font-semibold">{filteredPayroll.length} payroll record{filteredPayroll.length !== 1 ? 's' : ''}</div>
          </div>

          <div className="panel">
            <div className="table-wrapper">
              {filteredPayroll.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">💼</div>
                  <div className="empty-state-title">No payroll statements found</div>
                  <div className="empty-state-desc">Generate monthly payroll records using the action button above.</div>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Employee Name</th>
                      <th>Staff Category</th>
                      <th>Billing Month</th>
                      <th className="num">Base Salary</th>
                      <th className="num">Deductions</th>
                      <th className="num">Net Pay</th>
                      <th>Disbursement Status</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayroll.map(r => (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{personNames[r.person_id] ?? r.person_id.slice(0, 8) + '…'}</td>
                        <td className="text-sm" style={{ textTransform: 'capitalize' }}>
                          <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>{r.staff_type}</span>
                        </td>
                        <td className="text-sm text-muted tabular-nums">{MONTHS[r.month - 1]} {r.year}</td>
                        <td className="num tabular-nums">₹{Number(r.base_salary).toLocaleString()}</td>
                        <td className="num text-muted tabular-nums">₹{Number(r.deductions).toLocaleString()}</td>
                        <td className="num tabular-nums" style={{ fontWeight: 700, color: 'var(--slate-900)' }}>₹{Number(r.net_pay).toLocaleString()}</td>
                        <td>
                          <span className={`badge ${r.payment_status === 'paid' ? 'badge-success' : 'badge-warning'}`}>
                            {r.payment_status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => { setPayslipRecord(r); setShowPayslip(true) }}>
                              📄 Payslip
                            </button>
                            {canWrite && (
                              <>
                                <button className="btn btn-secondary btn-sm" onClick={() => { setEditing(r); setForm({ ...r }); setFormErrors({}); setShowModal(true); setError(null) }}>Edit</button>
                                <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r)}>Delete</button>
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
        </>
      )}

      {/* Add/edit payroll modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{editing ? 'Edit Payroll Statement' : 'New Payroll Disbursement'}</h2>
                <p className="card-subtitle">Calculate monthly compensation and statutory deductions</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Staff Category <span className="req">*</span></label>
                <select className="form-select" value={form.staff_type ?? 'faculty'} onChange={e => setForm(f => ({ ...f, staff_type: e.target.value as Payroll['staff_type'], person_id: undefined }))}>
                  <option value="faculty">Faculty Member</option>
                  <option value="staff">Administrative Staff</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Employee <span className="req">*</span></label>
                <select className="form-select" value={form.person_id ?? ''} onChange={e => { setForm(f => ({ ...f, person_id: e.target.value })); setFormErrors(fe => ({ ...fe, person_id: undefined })) }}>
                  <option value="">Select person</option>
                  {(form.staff_type === 'faculty' ? faculty : staff).map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                {formErrors.person_id && <span className="form-error">{formErrors.person_id}</span>}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Pay Month <span className="req">*</span></label>
                <select className="form-select" value={form.month ?? currentMonth} onChange={e => setForm(f => ({ ...f, month: Number(e.target.value) }))}>
                  {MONTHS.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Pay Year <span className="req">*</span></label>
                <input type="number" className="form-input" value={form.year ?? currentYear} onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Base Salary (₹) <span className="req">*</span></label>
                <input type="number" className="form-input" value={form.base_salary ?? ''} onChange={e => { setForm(f => ({ ...f, base_salary: Number(e.target.value) })); setFormErrors(fe => ({ ...fe, base_salary: undefined })) }} />
                {formErrors.base_salary && <span className="form-error">{formErrors.base_salary}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Deductions (₹)</label>
                <input type="number" className="form-input" value={form.deductions ?? 0} onChange={e => setForm(f => ({ ...f, deductions: Number(e.target.value) }))} />
              </div>
            </div>
            {/* Net pay preview */}
            <div style={{ padding: '10px 14px', background: 'var(--slate-50)', borderRadius: 'var(--radius)', border: '1px solid var(--border-color)', marginBottom: 16, fontSize: '13.5px', color: 'var(--slate-700)', display: 'flex', justifyContent: 'space-between' }}>
              <span>Computed Net Pay:</span>
              <strong style={{ color: 'var(--primary)' }}>₹{(Number(form.base_salary ?? 0) - Number(form.deductions ?? 0)).toLocaleString()}</strong>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Payment Status</label>
                <select className="form-select" value={form.payment_status ?? 'pending'} onChange={e => setForm(f => ({ ...f, payment_status: e.target.value as Payroll['payment_status'] }))}>
                  <option value="pending">Pending</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Disbursement Date</label>
                <input type="date" className="form-input" value={form.payment_date ?? ''} onChange={e => setForm(f => ({ ...f, payment_date: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="payroll-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save Payroll Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payslip modal */}
      {showPayslip && payslipRecord && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowPayslip(false) }}>
          <div className="modal" style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Employee Salary Payslip</h2>
                <p className="card-subtitle">{MONTHS[payslipRecord.month - 1]} {payslipRecord.year}</p>
              </div>
              <button className="modal-close" onClick={() => setShowPayslip(false)}>✕</button>
            </div>
            <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                🖨️ Print Payslip
              </button>
            </div>
            <div style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius)', padding: 24, background: 'var(--slate-50)' }}>
              <div style={{ textAlign: 'center', marginBottom: 20 }}>
                <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--primary)' }}>College ERP Cloud</div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'var(--slate-900)' }}>Monthly Salary Slip</div>
                <div className="text-xs text-muted" style={{ marginTop: 2 }}>{MONTHS[payslipRecord.month - 1]} {payslipRecord.year}</div>
              </div>
              <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '0 0 16px 0' }} />
              <table style={{ width: '100%', fontSize: 'var(--text-sm)', borderCollapse: 'collapse' }}>
                <tbody>
                  {[
                    ['Employee Name', personNames[payslipRecord.person_id] ?? '—'],
                    ['Staff Type', payslipRecord.staff_type],
                    ['Pay Period', `${MONTHS[payslipRecord.month - 1]} ${payslipRecord.year}`],
                    ['Base Gross Salary', `₹${Number(payslipRecord.base_salary).toLocaleString()}`],
                    ['Deductions', `₹${Number(payslipRecord.deductions).toLocaleString()}`],
                    ['Net Disbursed Pay', `₹${Number(payslipRecord.net_pay).toLocaleString()}`],
                    ['Disbursement Status', payslipRecord.payment_status],
                    ['Payment Date', payslipRecord.payment_date ?? '—'],
                  ].map(([label, value]) => (
                    <tr key={label} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '8px 0', color: 'var(--slate-500)', width: '45%' }}>{label}</td>
                      <td style={{ padding: '8px 0', fontWeight: label === 'Net Disbursed Pay' ? 700 : 500, textTransform: (label === 'Staff Type' || label === 'Disbursement Status') ? 'capitalize' : 'none' }}>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowPayslip(false)}>Close Slip</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
