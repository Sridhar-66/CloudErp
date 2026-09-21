'use client'

import { useEffect, useState } from 'react'
import { useUser } from '@/lib/hooks/useUser'
import { createClient } from '@/lib/supabase/client'
import PageHeader from '@/components/layout/PageHeader'
import type { Book, LibraryIssue, Student, Faculty } from '@/lib/types/database.types'

export default function LibraryPage() {
  const { role, profile } = useUser()
  const supabase = createClient()

  const [books, setBooks] = useState<Book[]>([])
  const [issues, setIssues] = useState<LibraryIssue[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [facultyList, setFacultyList] = useState<Faculty[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'catalog' | 'issues'>('catalog')
  const [showModal, setShowModal] = useState(false)
  const [editingBook, setEditingBook] = useState<Book | null>(null)
  const [bookForm, setBookForm] = useState<Partial<Book>>({})
  const [bookFormErrors, setBookFormErrors] = useState<{ title?: string; author?: string }>({})
  const [showIssueModal, setShowIssueModal] = useState(false)
  const [issueForm, setIssueForm] = useState<{ book_id: string; borrower_type: 'student' | 'faculty'; borrower_id: string }>({ book_id: '', borrower_type: 'student', borrower_id: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bookSearch, setBookSearch] = useState('')
  const today = new Date().toISOString().slice(0, 10)

  useEffect(() => { loadData() }, [role])

  async function loadData() {
    setLoading(true)
    let issueQuery = supabase
      .from('library_issues')
      .select('*, books(title, author)')
      .order('issue_date', { ascending: false })

    if (role === 'student' && profile?.student_id) {
      issueQuery = issueQuery.eq('borrower_id', profile.student_id).eq('borrower_type', 'student')
    } else if (role === 'faculty' && profile?.faculty_id) {
      issueQuery = issueQuery.eq('borrower_id', profile.faculty_id).eq('borrower_type', 'faculty')
    }

    const [bookRes, issueRes, studRes, facRes] = await Promise.all([
      supabase.from('books').select('*').order('title'),
      issueQuery,
      supabase.from('students').select('id, name').eq('status', 'active').limit(200),
      supabase.from('faculty').select('id, name').eq('status', 'active'),
    ])

    setBooks((bookRes.data ?? []) as Book[])
    setIssues((issueRes.data ?? []) as LibraryIssue[])
    setStudents((studRes.data ?? []) as Student[])
    setFacultyList((facRes.data ?? []) as Faculty[])
    setLoading(false)
  }

  // ── Book CRUD ─────────────────────────────────────────────────────────────
  function validateBook(): boolean {
    const errs: { title?: string; author?: string } = {}
    if (!bookForm.title?.trim()) errs.title = 'Title is required.'
    if (!bookForm.author?.trim()) errs.author = 'Author is required.'
    setBookFormErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSaveBook() {
    if (!validateBook()) return
    setSaving(true)
    setError(null)
    const payload = {
      title: bookForm.title,
      author: bookForm.author,
      isbn: bookForm.isbn || null,
      category: bookForm.category || null,
      total_copies: Number(bookForm.total_copies ?? 1),
      available_copies: Number(bookForm.available_copies ?? 1),
    }
    const res = editingBook
      ? await supabase.from('books').update(payload).eq('id', editingBook.id)
      : await supabase.from('books').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowModal(false)
    loadData()
    setSaving(false)
  }

  async function handleDeleteBook(b: Book) {
    if (!confirm(`Delete book "${b.title}" by ${b.author}? This cannot be undone.`)) return
    await supabase.from('books').delete().eq('id', b.id)
    loadData()
  }

  // ── Issue ─────────────────────────────────────────────────────────────────
  function openIssueModal() {
    const defaultBorrowerType = (role === 'faculty') ? 'faculty' : 'student'
    const defaultBorrowerId = (role === 'student' ? profile?.student_id : role === 'faculty' ? profile?.faculty_id : '') ?? ''
    setIssueForm({ book_id: '', borrower_type: defaultBorrowerType, borrower_id: defaultBorrowerId })
    setShowIssueModal(true)
    setError(null)
  }

  async function handleIssue() {
    if (!issueForm.book_id) { setError('Select a book.'); return }
    if (!issueForm.borrower_id) { setError('Select a borrower.'); return }
    setSaving(true)
    setError(null)
    const dueDate = new Date()
    dueDate.setDate(dueDate.getDate() + 14)
    const payload = {
      book_id: issueForm.book_id,
      borrower_type: issueForm.borrower_type,
      borrower_id: issueForm.borrower_id,
      issue_date: new Date().toISOString().slice(0, 10),
      due_date: dueDate.toISOString().slice(0, 10),
      status: 'issued' as const,
    }
    const res = await supabase.from('library_issues').insert(payload)
    if (res.error) { setError(res.error.message); setSaving(false); return }
    setShowIssueModal(false)
    loadData()
    setSaving(false)
  }

  // ── Return ────────────────────────────────────────────────────────────────
  async function handleReturn(i: LibraryIssue) {
    const title = (i as any).books?.title ?? 'this book'
    if (!confirm(`Mark "${title}" as returned?`)) return
    await supabase.from('library_issues').update({
      return_date: new Date().toISOString().slice(0, 10),
      status: 'available',
    }).eq('id', i.id)
    loadData()
  }

  const canManage = role === 'principal' || role === 'super_admin'
  const canIssue = role === 'student' || role === 'faculty' || canManage
  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <span>Loading library catalog…</span>
      </div>
    )
  }

  const filteredBooks = books.filter(b =>
    !bookSearch || b.title.toLowerCase().includes(bookSearch.toLowerCase()) || b.author.toLowerCase().includes(bookSearch.toLowerCase())
  )

  const issuesWithOverdue = issues.map(i => ({
    ...i,
    isOverdue: !i.return_date && i.due_date < today,
  }))

  return (
    <>
      <PageHeader
        title="Library & Resources"
        subtitle="Manage repository catalog, textbook circulation, and borrow/return cycles"
        icon="📚"
        accent="violet"
        action={
          <div style={{ display: 'flex', gap: 10 }}>
            {canIssue && (
              <button id="library-request" className="btn btn-secondary" onClick={openIssueModal}>
                {canManage ? 'Issue Book' : 'Request Book Borrow'}
              </button>
            )}
            {canManage && (
              <button id="library-new-book" className="btn btn-primary" onClick={() => { setEditingBook(null); setBookForm({ total_copies: 1, available_copies: 1 }); setBookFormErrors({}); setShowModal(true); setError(null) }}>
                <span>+</span> Add Book
              </button>
            )}
          </div>
        }
      />

      {/* Tabs */}
      <div className="tabs-container">
        {(['catalog', 'issues'] as const).map(t => (
          <button
            key={t}
            className={`tab-btn${tab === t ? ' active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'catalog' ? 'Book Repository' : 'Circulation & Returns'}
          </button>
        ))}
      </div>

      {/* Catalog tab */}
      {tab === 'catalog' && (
        <>
          <div className="toolbar">
            <div className="toolbar-left">
              <div className="search-input-wrapper">
                <span className="search-icon">🔍</span>
                <input
                  className="form-input"
                  placeholder="Search title, author, or keywords…"
                  value={bookSearch}
                  onChange={e => setBookSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="text-sm text-muted font-semibold">{filteredBooks.length} volume{filteredBooks.length !== 1 ? 's' : ''}</div>
          </div>
          <div className="panel">
            <div className="table-wrapper">
              {filteredBooks.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">📚</div>
                  <div className="empty-state-title">{bookSearch ? 'No volumes match your search' : 'No books in repository'}</div>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title & Book Details</th>
                      <th>Author</th>
                      <th>ISBN</th>
                      <th>Category</th>
                      <th className="num">Total Copies</th>
                      <th className="num">Available</th>
                      {canManage && <th style={{ textAlign: 'right' }}>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBooks.map(b => (
                      <tr key={b.id}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{b.title}</div>
                        </td>
                        <td className="text-sm">{b.author}</td>
                        <td className="text-sm text-muted tabular-nums">{b.isbn ?? '—'}</td>
                        <td className="text-sm">
                          {b.category ? <span className="badge badge-neutral">{b.category}</span> : '—'}
                        </td>
                        <td className="num tabular-nums">{b.total_copies}</td>
                        <td className="num tabular-nums" style={{ color: b.available_copies === 0 ? 'var(--danger-text)' : 'var(--success-text)', fontWeight: 700 }}>
                          {b.available_copies}
                        </td>
                        {canManage && (
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button className="btn btn-secondary btn-sm" onClick={() => { setEditingBook(b); setBookForm({ ...b }); setBookFormErrors({}); setShowModal(true); setError(null) }}>Edit</button>
                              <button className="btn btn-danger btn-sm" onClick={() => handleDeleteBook(b)}>Delete</button>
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

      {/* Issues tab */}
      {tab === 'issues' && (
        <div className="panel">
          <div className="table-wrapper">
            {issuesWithOverdue.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">📖</div>
                <div className="empty-state-title">No circulation records found</div>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Book Title</th>
                    <th>Issue Date</th>
                    <th>Due Date</th>
                    <th>Return Date</th>
                    <th>Status</th>
                    {canManage && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {issuesWithOverdue.map(i => (
                    <tr key={i.id}>
                      <td style={{ fontWeight: 600, color: 'var(--slate-900)' }}>{(i as any).books?.title ?? '—'}</td>
                      <td className="text-sm text-muted tabular-nums">{i.issue_date}</td>
                      <td className="text-sm tabular-nums" style={{ color: i.isOverdue ? 'var(--danger-text)' : 'inherit', fontWeight: i.isOverdue ? 700 : 400 }}>
                        {i.due_date}
                      </td>
                      <td className="text-sm text-muted tabular-nums">{i.return_date ?? '—'}</td>
                      <td>
                        <span className={`badge ${i.isOverdue ? 'badge-danger' : i.status === 'available' ? 'badge-success' : 'badge-warning'}`}>
                          {i.isOverdue ? 'Overdue' : i.status}
                        </span>
                      </td>
                      {canManage && (
                        <td style={{ textAlign: 'right' }}>
                          {!i.return_date && (
                            <button className="btn btn-secondary btn-sm" onClick={() => handleReturn(i)}>
                              ✓ Mark Returned
                            </button>
                          )}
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

      {/* Book modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{editingBook ? 'Edit Book Record' : 'Register New Volume'}</h2>
                <p className="card-subtitle">Book metadata and inventory tracking</p>
              </div>
              <button className="modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-group">
              <label className="form-label">Book Title <span className="req">*</span></label>
              <input className="form-input" placeholder="e.g. Introduction to Algorithms" value={bookForm.title ?? ''} onChange={e => { setBookForm(f => ({ ...f, title: e.target.value })); setBookFormErrors(fe => ({ ...fe, title: undefined })) }} />
              {bookFormErrors.title && <span className="form-error">{bookFormErrors.title}</span>}
            </div>
            <div className="form-group">
              <label className="form-label">Author(s) <span className="req">*</span></label>
              <input className="form-input" placeholder="e.g. Cormen, Leiserson, Rivest, Stein" value={bookForm.author ?? ''} onChange={e => { setBookForm(f => ({ ...f, author: e.target.value })); setBookFormErrors(fe => ({ ...fe, author: undefined })) }} />
              {bookFormErrors.author && <span className="form-error">{bookFormErrors.author}</span>}
            </div>
            <div className="form-row">
              <div className="form-group"><label className="form-label">ISBN Identifier</label><input className="form-input" placeholder="978-0262033848" value={bookForm.isbn ?? ''} onChange={e => setBookForm(f => ({ ...f, isbn: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Subject Category</label><input className="form-input" placeholder="Computer Science, Physics..." value={bookForm.category ?? ''} onChange={e => setBookForm(f => ({ ...f, category: e.target.value }))} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label className="form-label">Total Copies</label><input type="number" className="form-input" value={bookForm.total_copies ?? 1} onChange={e => setBookForm(f => ({ ...f, total_copies: Number(e.target.value) }))} /></div>
              <div className="form-group"><label className="form-label">Available Copies</label><input type="number" className="form-input" value={bookForm.available_copies ?? 1} onChange={e => setBookForm(f => ({ ...f, available_copies: Number(e.target.value) }))} /></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="library-save" className="btn btn-primary" onClick={handleSaveBook} disabled={saving}>
                {saving ? 'Saving…' : 'Save Book'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Issue modal */}
      {showIssueModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowIssueModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{canManage ? 'Issue Book to Borrower' : 'Request Book Issue'}</h2>
                <p className="card-subtitle">Select available volume from repository</p>
              </div>
              <button className="modal-close" onClick={() => setShowIssueModal(false)}>✕</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-group">
              <label className="form-label">Book Volume <span className="req">*</span></label>
              <select className="form-select" value={issueForm.book_id} onChange={e => setIssueForm(f => ({ ...f, book_id: e.target.value }))}>
                <option value="">Select book</option>
                {books.filter(b => b.available_copies > 0).map(b => <option key={b.id} value={b.id}>{b.title} — {b.author} ({b.available_copies} available)</option>)}
              </select>
            </div>
            {canManage && (
              <>
                <div className="form-group">
                  <label className="form-label">Borrower Role</label>
                  <select className="form-select" value={issueForm.borrower_type} onChange={e => setIssueForm(f => ({ ...f, borrower_type: e.target.value as 'student' | 'faculty', borrower_id: '' }))}>
                    <option value="student">Student</option>
                    <option value="faculty">Faculty Member</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Borrower Name <span className="req">*</span></label>
                  <select className="form-select" value={issueForm.borrower_id} onChange={e => setIssueForm(f => ({ ...f, borrower_id: e.target.value }))}>
                    <option value="">Select {issueForm.borrower_type}</option>
                    {(issueForm.borrower_type === 'student' ? students : facultyList).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </>
            )}
            <p className="text-xs text-muted" style={{ marginTop: 4 }}>Standard lending window: 14 days ({new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)})</p>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowIssueModal(false)}>Cancel</button>
              <button id="library-issue-save" className="btn btn-primary" onClick={handleIssue} disabled={saving}>
                {saving ? 'Issuing…' : canManage ? 'Issue Book' : 'Submit Borrow Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
