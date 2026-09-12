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

  if (loading) return <div className="loading">Loading HR & Payroll…</div>

  return (
    <>
      <PageHeader
        title="HR & Payroll"
        subtitle="Staff directory and salary records"
        action={canWrite && tab === 'payroll' ? (
          <button id="payroll-new" className="btn btn-primary" onClick={() => {
            setEditing(null)
            setForm({ staff_type: 'faculty', month: currentMonth, year: currentYear, payment_status: 'pending', deductions: 0 })
            setFormErrors({})
            setShowModal(true)
            setError(null)
          }}>Add payroll record</button>
        ) : undefined}
      />

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 20, borderBottom: '1px solid var(--line)' }}>
        {(['staff', 'payroll'] as const).map(t => (
          <button
            key={t}
            style={{ padding: '8px 16px', background: 'none', border: 'none', borderBottom: tab === t ? '2px solid var(--brass)' : '2px solid transparent', cursor: 'pointer', fontSize: 'var(--text-sm)', color: tab === t ? 'var(--ink)' : 'var(--ink-muted)', fontFamily: 'var(--font-body)' }}
            onClick={() => setTab(t)}
          >
            {t === 'staff' ? 'Staff directory' : 'Payroll records'}
          </button>
        ))}
      </div>

      {/* ── Staff directory tab ── */}
      {tab === 'staff' && (
        <>
          <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-muted)', marginBottom: 12 }}>Faculty</h2>
          <div className="panel" style={{ marginBottom: 24 }}>
            <div className="table-wrapper">
              {faculty.length === 0 ? (
                <div className="empty-state">No faculty records.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Designation</th>
                      <th>Joining date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {faculty.map(f => (
                      <tr key={f.id}>
                        <td style={{ fontWeight: 500 }}>{f.name}</td>
                        <td className="text-sm text-muted">{f.email}</td>
                        <td className="text-sm">{f.designation ?? '—'}</td>
                        <td className="text-sm text-muted">{f.joining_date ?? '—'}</td>
                        <td><span className={`status ${f.status === 'active' ? 'status-green' : 'status-muted'}`}>{f.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--text-sm)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-muted)', marginBottom: 12 }}>Administrative Staff</h2>
          <div className="panel">
            <div className="table-wrapper">
              {staff.length === 0 ? (
                <div className="empty-state">No staff records.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Designation</th>
                      <th>Joining date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staff.map(s => (
                      <tr key={s.id}>
                        <td style={{ fontWeight: 500 }}>{s.name}</td>
                        <td className="text-sm text-muted">{s.email}</td>
                        <td className="text-sm">{s.designation ?? '—'}</td>
                        <td className="text-sm text-muted">{s.joining_date ?? '—'}</td>
                        <td><span className={`status ${s.status === 'active' ? 'status-green' : 'status-muted'}`}>{s.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}

      {/* ── Payroll tab ── */}
      {tab === 'payroll' && (
        <>
          <div className="toolbar">
            <div className="toolbar-left">
              <select className="form-select" style={{ width: 150 }} value={filterStaffType} onChange={e => setFilterStaffType(e.target.value)}>
                <option value="">All types</option>
                <option value="faculty">Faculty</option>
                <option value="staff">Staff</option>
              </select>
              <select className="form-select" style={{ width: 150 }} value={filterPayStatus} onChange={e => setFilterPayStatus(e.target.value)}>
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <div className="text-sm text-muted">{filteredPayroll.length} record{filteredPayroll.length !== 1 ? 's' : ''}</div>
          </div>

          <div className="panel">
            <div className="table-wrapper">
              {filteredPayroll.length === 0 ? (
                <div className="empty-state">No payroll records found.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th>Month / Year</th>
                      <th className="num">Base salary</th>
                      <th className="num">Deductions</th>
                      <th className="num">Net pay</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayroll.map(r => (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 500 }}>{personNames[r.person_id] ?? r.person_id.slice(0, 8) + '…'}</td>
                        <td className="text-sm" style={{ textTransform: 'capitalize' }}>{r.staff_type}</td>
                        <td className="text-sm text-muted">{MONTHS[r.month - 1]} {r.year}</td>
                        <td className="num">₹{Number(r.base_salary).toLocaleString()}</td>
                        <td className="num text-muted">₹{Number(r.deductions).toLocaleString()}</td>
                        <td className="num" style={{ fontWeight: 600 }}>₹{Number(r.net_pay).toLocaleString()}</td>
                        <td><span className={`status ${r.payment_status === 'paid' ? 'status-green' : 'status-brass'}`}>{r.payment_status}</span></td>
                        <td>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button className="btn btn-secondary btn-sm" onClick={() => { setPayslipRecord(r); setShowPayslip(true) }}>Payslip</button>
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
              <h2 className="modal-title">{editing ? 'Edit payroll record' : 'New payroll record'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Staff type *</label>
                <select className="form-select" value={form.staff_type ?? 'faculty'} onChange={e => setForm(f => ({ ...f, staff_type: e.target.value as Payroll['staff_type'], person_id: undefined }))}>
                  <option value="faculty">Faculty</option>
                  <option value="staff">Staff</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Person *</label>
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
                <label className="form-label">Month *</label>
                <select className="form-select" value={form.month ?? currentMonth} onChange={e => setForm(f => ({ ...f, month: Number(e.target.value) }))}>
                  {MONTHS.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Year *</label>
                <input type="number" className="form-input" value={form.year ?? currentYear} onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Base salary (₹) *</label>
                <input type="number" className="form-input" value={form.base_salary ?? ''} onChange={e => { setForm(f => ({ ...f, base_salary: Number(e.target.value) })); setFormErrors(fe => ({ ...fe, base_salary: undefined })) }} />
                {formErrors.base_salary && <span className="form-error">{formErrors.base_salary}</span>}
              </div>
              <div className="form-group">
                <label className="form-label">Deductions (₹)</label>
                <input type="number" className="form-input" value={form.deductions ?? 0} onChange={e => setForm(f => ({ ...f, deductions: Number(e.target.value) }))} />
              </div>
            </div>
            {/* Net pay preview */}
            <div className="text-sm" style={{ marginBottom: 16, padding: '8px 0', borderTop: '1px solid var(--line)' }}>
              Net pay: <strong>₹{(Number(form.base_salary ?? 0) - Number(form.deductions ?? 0)).toLocaleString()}</strong>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Payment status</label>
                <select className="form-select" value={form.payment_status ?? 'pending'} onChange={e => setForm(f => ({ ...f, payment_status: e.target.value as Payroll['payment_status'] }))}>
                  <option value="pending">Pending</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Payment date</label>
                <input type="date" className="form-input" value={form.payment_date ?? ''} onChange={e => setForm(f => ({ ...f, payment_date: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="payroll-save" className="btn btn-primary" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Payslip modal */}
      {showPayslip && payslipRecord && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowPayslip(false) }}>
          <div className="modal" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h2 className="modal-title">Payslip</h2>
              <button className="modal-close" onClick={() => setShowPayslip(false)}>×</button>
            </div>
            <div style={{ marginBottom: 16 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>Print / save as PDF</button>
            </div>
            <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius)', padding: 24 }}>
              <div style={{ textAlign: 'center', marginBottom: 20 }}>
                <div style={{ fontFamily: 'var(--font-body)', fontSize: 'var(--text-xs)', fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase' }}>College ERP</div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-lg)', fontWeight: 300, marginTop: 4 }}>Payslip</div>
                <div className="text-xs text-muted" style={{ marginTop: 4 }}>{MONTHS[payslipRecord.month - 1]} {payslipRecord.year}</div>
              </div>
              <hr style={{ border: 'none', borderTop: '1px solid var(--line)', margin: '0 0 16px 0' }} />
              <table style={{ width: '100%', fontSize: 'var(--text-sm)', borderCollapse: 'collapse' }}>
                <tbody>
                  {[
                    ['Employee', personNames[payslipRecord.person_id] ?? '—'],
                    ['Type', payslipRecord.staff_type],
                    ['Month / Year', `${MONTHS[payslipRecord.month - 1]} ${payslipRecord.year}`],
                    ['Base salary', `₹${Number(payslipRecord.base_salary).toLocaleString()}`],
                    ['Deductions', `₹${Number(payslipRecord.deductions).toLocaleString()}`],
                    ['Net pay', `₹${Number(payslipRecord.net_pay).toLocaleString()}`],
                    ['Payment status', payslipRecord.payment_status],
                    ['Payment date', payslipRecord.payment_date ?? '—'],
                  ].map(([label, value]) => (
                    <tr key={label}>
                      <td style={{ padding: '6px 0', color: 'var(--ink-muted)', width: '40%' }}>{label}</td>
                      <td style={{ padding: '6px 0', fontWeight: label === 'Net pay' ? 700 : 400, textTransform: (label === 'Type' || label === 'Payment status') ? 'capitalize' : 'none' }}>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowPayslip(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
