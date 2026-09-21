'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'

// Types for view data
interface FeeSummary { total_due: number; total_paid: number; total_balance: number; defaulter_count: number }
interface StructureOverview { department_count: number; course_count: number; section_count: number; active_students: number; active_faculty: number; active_staff: number }
interface StudentStats { attendance_pct: number | null; total_balance: number | null }

export default function DashboardPage() {
  const { role, profile, loading } = useUser()
  const supabase = createClient()

  const [feeSummary, setFeeSummary] = useState<FeeSummary | null>(null)
  const [structure, setStructure] = useState<StructureOverview | null>(null)
  const [studentStats, setStudentStats] = useState<StudentStats | null>(null)
  const [recentNotices, setRecentNotices] = useState<Array<{ id: string; title: string; post_date: string }>>([])
  const [dataLoading, setDataLoading] = useState(true)

  useEffect(() => {
    if (!role) return
    loadData()
  }, [role, profile])

  async function loadData() {
    setDataLoading(true)

    // Fire all queries in parallel based on role
    const noticePromise = supabase
      .from('notices')
      .select('id, title, post_date')
      .order('post_date', { ascending: false })
      .limit(5)

    if (role === 'principal' || role === 'super_admin') {
      const [feeRes, structRes, noticeRes] = await Promise.all([
        supabase.from('v_fee_summary').select('*').single(),
        supabase.from('v_structure_overview').select('*').single(),
        noticePromise,
      ])
      setFeeSummary(feeRes.data as FeeSummary)
      setStructure(structRes.data as StructureOverview)
      setRecentNotices(noticeRes.data ?? [])
    } else if (role === 'student' && profile?.student_id) {
      const [attRes, feeRes, noticeRes] = await Promise.all([
        supabase.from('v_student_attendance_summary').select('*').eq('student_id', profile.student_id).single(),
        supabase.from('v_student_fee_summary').select('*').eq('student_id', profile.student_id).single(),
        noticePromise,
      ])
      setStudentStats({
        attendance_pct: attRes.data?.attendance_pct ?? null,
        total_balance: feeRes.data?.total_balance ?? null,
      })
      setRecentNotices(noticeRes.data ?? [])
    } else {
      // Faculty and other roles — just load notices
      const { data: noticeData } = await noticePromise
      setRecentNotices(noticeData ?? [])
    }

    setDataLoading(false)
  }

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading dashboard…</span>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={role ? `Welcome back — ${role.replace('_', ' ')} view` : 'Campus Overview'}
        icon="📊"
        accent="blue"
      />

      {/* Principal / Super Admin — full stats */}
      {(role === 'principal' || role === 'super_admin') && structure && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Active Students</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-blue-bg)', color: 'var(--chip-blue-text)' }}>
                  👨‍🎓
                </div>
              </div>
              <div className="stat-value">{structure.active_students}</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Faculty Members</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-indigo-bg)', color: 'var(--chip-indigo-text)' }}>
                  👨‍🏫
                </div>
              </div>
              <div className="stat-value">{structure.active_faculty}</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Staff Members</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-sky-bg)', color: 'var(--chip-sky-text)' }}>
                  👥
                </div>
              </div>
              <div className="stat-value">{structure.active_staff}</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Departments</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-violet-bg)', color: 'var(--chip-violet-text)' }}>
                  🏛️
                </div>
              </div>
              <div className="stat-value">{structure.department_count}</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Courses</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-emerald-bg)', color: 'var(--chip-emerald-text)' }}>
                  📚
                </div>
              </div>
              <div className="stat-value">{structure.course_count}</div>
            </div>

            <div className="stat-card">
              <div className="stat-card-top">
                <span className="stat-label">Sections</span>
                <div className="stat-icon-chip" style={{ background: 'var(--chip-amber-bg)', color: 'var(--chip-amber-text)' }}>
                  🗂️
                </div>
              </div>
              <div className="stat-value">{structure.section_count}</div>
            </div>
          </div>

          {role === 'principal' && feeSummary && (
            <div className="panel" style={{ marginBottom: 28 }}>
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Institutional Fee Overview</h2>
                  <p className="card-subtitle">Real-time aggregate collection and outstanding ledger</p>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20 }}>
                <div style={{ padding: '16px', background: 'var(--slate-50)', borderRadius: 'var(--radius)', border: '1px solid var(--border-color)' }}>
                  <div className="stat-label" style={{ marginBottom: 6 }}>Total Collected</div>
                  <div className="stat-value" style={{ color: 'var(--success-text)', fontSize: '24px' }}>
                    ₹{Number(feeSummary.total_paid ?? 0).toLocaleString()}
                  </div>
                </div>
                <div style={{ padding: '16px', background: 'var(--slate-50)', borderRadius: 'var(--radius)', border: '1px solid var(--border-color)' }}>
                  <div className="stat-label" style={{ marginBottom: 6 }}>Outstanding Balance</div>
                  <div className="stat-value" style={{ color: 'var(--danger-text)', fontSize: '24px' }}>
                    ₹{Number(feeSummary.total_balance ?? 0).toLocaleString()}
                  </div>
                </div>
                <div style={{ padding: '16px', background: 'var(--slate-50)', borderRadius: 'var(--radius)', border: '1px solid var(--border-color)' }}>
                  <div className="stat-label" style={{ marginBottom: 6 }}>Fee Defaulters</div>
                  <div className="stat-value" style={{ color: 'var(--warning-text)', fontSize: '24px' }}>
                    {feeSummary.defaulter_count ?? 0}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Student dashboard */}
      {role === 'student' && studentStats && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Overall Attendance</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-emerald-bg)', color: 'var(--chip-emerald-text)' }}>
                📅
              </div>
            </div>
            <div className="stat-value">{studentStats.attendance_pct ?? '—'}%</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-top">
              <span className="stat-label">Fee Balance Due</span>
              <div className="stat-icon-chip" style={{ background: 'var(--chip-orange-bg)', color: 'var(--chip-orange-text)' }}>
                💳
              </div>
            </div>
            <div
              className="stat-value"
              style={{
                color: studentStats.total_balance && studentStats.total_balance > 0 ? 'var(--danger)' : 'var(--success)',
              }}
            >
              ₹{Number(studentStats.total_balance ?? 0).toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {/* Faculty dashboard */}
      {role === 'faculty' && (
        <div className="panel" style={{ marginBottom: 28 }}>
          <div className="panel-header">
            <h2 className="panel-title">Faculty Workspace</h2>
          </div>
          <p className="text-muted text-sm">
            Your assigned classes, attendance registers, and grade submission sheets are accessible via the Attendance, Timetable, and Exams modules in the navigation.
          </p>
        </div>
      )}

      {/* Recent notices */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Recent Institutional Notices</h2>
            <p className="card-subtitle">Official announcements from the administration</p>
          </div>
        </div>

        {recentNotices.length > 0 ? (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Notice Subject</th>
                  <th style={{ width: 140 }}>Post Date</th>
                </tr>
              </thead>
              <tbody>
                {recentNotices.map(notice => (
                  <tr key={notice.id}>
                    <td style={{ fontWeight: 500, color: 'var(--slate-900)' }}>{notice.title}</td>
                    <td className="text-muted text-sm tabular-nums">{notice.post_date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon">📢</div>
            <div className="empty-state-title">No notices posted</div>
            <div className="empty-state-desc">New campus announcements will appear here when published.</div>
          </div>
        )}
      </div>
    </>
  )
}
