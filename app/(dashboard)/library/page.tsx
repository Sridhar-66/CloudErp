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
  if (loading) return <div className="loading">Loading library…</div>

  const filteredBooks = books.filter(b =>
    !bookSearch || b.title.toLowerCase().includes(bookSearch.toLowerCase()) || b.author.toLowerCase().includes(bookSearch.toLowerCase())
  )

  // Overdue detection
  const issuesWithOverdue = issues.map(i => ({
    ...i,
    isOverdue: !i.return_date && i.due_date < today,
  }))

  return (
    <>
      <PageHeader
        title="Library"
        subtitle="Book catalog and issue/return records"
        action={
          <div style={{ display: 'flex', gap: 8 }}>
            {canIssue && (
              <button id="library-request" className="btn btn-secondary" onClick={openIssueModal}>
                {canManage ? 'Issue book' : 'Request book'}
              </button>
            )}
            {canManage && (
              <button id="library-new-book" className="btn btn-primary" onClick={() => { setEditingBook(null); setBookForm({ total_copies: 1, available_copies: 1 }); setBookFormErrors({}); setShowModal(true); setError(null) }}>
                Add book
              </button>
            )}
          </div>
        }
      />

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 20, borderBottom: '1px solid var(--line)' }}>
        {(['catalog', 'issues'] as const).map(t => (
          <button
            key={t}
            className="btn btn-secondary btn-sm"
            style={{ borderRadius: 0, borderBottom: tab === t ? '2px solid var(--brass)' : '2px solid transparent', borderLeft: 'none', borderRight: 'none', borderTop: 'none', color: tab === t ? 'var(--ink)' : 'var(--ink-muted)' }}
            onClick={() => setTab(t)}
          >
            {t === 'catalog' ? 'Book catalog' : 'Issue / return records'}
          </button>
        ))}
      </div>

      {/* Catalog tab */}
      {tab === 'catalog' && (
        <>
          <div className="toolbar">
            <div className="toolbar-left">
              <input
                className="form-input"
                style={{ width: 260, padding: '6px 0' }}
                placeholder="Search title or author…"
                value={bookSearch}
                onChange={e => setBookSearch(e.target.value)}
              />
            </div>
            <div className="text-sm text-muted">{filteredBooks.length} book{filteredBooks.length !== 1 ? 's' : ''}</div>
          </div>
          <div className="panel">
            <div className="table-wrapper">
              {filteredBooks.length === 0 ? <div className="empty-state">{bookSearch ? 'No books match your search.' : 'No books in catalog.'}</div> : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Author</th>
                      <th>ISBN</th>
                      <th>Category</th>
                      <th className="num">Total</th>
                      <th className="num">Available</th>
                      {canManage && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBooks.map(b => (
                      <tr key={b.id}>
                        <td style={{ fontWeight: 500 }}>{b.title}</td>
                        <td className="text-sm">{b.author}</td>
                        <td className="text-sm text-muted">{b.isbn ?? '—'}</td>
                        <td className="text-sm">{b.category ?? '—'}</td>
                        <td className="num">{b.total_copies}</td>
                        <td className="num" style={{ color: b.available_copies === 0 ? 'var(--bordeaux)' : 'var(--sage)' }}>{b.available_copies}</td>
                        {canManage && (
                          <td>
                            <div style={{ display: 'flex', gap: 8 }}>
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
            {issuesWithOverdue.length === 0 ? <div className="empty-state">No issue records found.</div> : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Book</th>
                    <th>Issue date</th>
                    <th>Due date</th>
                    <th>Return date</th>
                    <th>Status</th>
                    {canManage && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {issuesWithOverdue.map(i => (
                    <tr key={i.id}>
                      <td style={{ fontWeight: 500 }}>{(i as any).books?.title ?? '—'}</td>
                      <td className="text-sm">{i.issue_date}</td>
                      <td className="text-sm" style={{ color: i.isOverdue ? 'var(--bordeaux)' : 'inherit' }}>{i.due_date}</td>
                      <td className="text-sm text-muted">{i.return_date ?? '—'}</td>
                      <td>
                        <span className={`status ${i.isOverdue ? 'status-red' : i.status === 'available' ? 'status-green' : 'status-brass'}`}>
                          {i.isOverdue ? 'Overdue' : i.status}
                        </span>
                      </td>
                      {canManage && (
                        <td>
                          {!i.return_date && (
                            <button className="btn btn-secondary btn-sm" onClick={() => handleReturn(i)}>Mark returned</button>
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
              <h2 className="modal-title">{editingBook ? 'Edit book' : 'Add book'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-group">
              <label className="form-label">Title *</label>
              <input className="form-input" value={bookForm.title ?? ''} onChange={e => { setBookForm(f => ({ ...f, title: e.target.value })); setBookFormErrors(fe => ({ ...fe, title: undefined })) }} />
              {bookFormErrors.title && <span className="form-error">{bookFormErrors.title}</span>}
            </div>
            <div className="form-group">
              <label className="form-label">Author *</label>
              <input className="form-input" value={bookForm.author ?? ''} onChange={e => { setBookForm(f => ({ ...f, author: e.target.value })); setBookFormErrors(fe => ({ ...fe, author: undefined })) }} />
              {bookFormErrors.author && <span className="form-error">{bookFormErrors.author}</span>}
            </div>
            <div className="form-row">
              <div className="form-group"><label className="form-label">ISBN</label><input className="form-input" value={bookForm.isbn ?? ''} onChange={e => setBookForm(f => ({ ...f, isbn: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Category</label><input className="form-input" value={bookForm.category ?? ''} onChange={e => setBookForm(f => ({ ...f, category: e.target.value }))} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label className="form-label">Total copies</label><input type="number" className="form-input" value={bookForm.total_copies ?? 1} onChange={e => setBookForm(f => ({ ...f, total_copies: Number(e.target.value) }))} /></div>
              <div className="form-group"><label className="form-label">Available copies</label><input type="number" className="form-input" value={bookForm.available_copies ?? 1} onChange={e => setBookForm(f => ({ ...f, available_copies: Number(e.target.value) }))} /></div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button id="library-save" className="btn btn-primary" onClick={handleSaveBook} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Issue modal */}
      {showIssueModal && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowIssueModal(false) }}>
          <div className="modal">
            <div className="modal-header">
              <h2 className="modal-title">{canManage ? 'Issue book' : 'Request a book'}</h2>
              <button className="modal-close" onClick={() => setShowIssueModal(false)}>×</button>
            </div>
            {error && <div className="auth-error">{error}</div>}
            <div className="form-group">
              <label className="form-label">Book *</label>
              <select className="form-select" value={issueForm.book_id} onChange={e => setIssueForm(f => ({ ...f, book_id: e.target.value }))}>
                <option value="">Select book</option>
                {books.filter(b => b.available_copies > 0).map(b => <option key={b.id} value={b.id}>{b.title} — {b.author} ({b.available_copies} available)</option>)}
              </select>
            </div>
            {canManage && (
              <>
                <div className="form-group">
                  <label className="form-label">Borrower type</label>
                  <select className="form-select" value={issueForm.borrower_type} onChange={e => setIssueForm(f => ({ ...f, borrower_type: e.target.value as 'student' | 'faculty', borrower_id: '' }))}>
                    <option value="student">Student</option>
                    <option value="faculty">Faculty</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Borrower *</label>
                  <select className="form-select" value={issueForm.borrower_id} onChange={e => setIssueForm(f => ({ ...f, borrower_id: e.target.value }))}>
                    <option value="">Select {issueForm.borrower_type}</option>
                    {(issueForm.borrower_type === 'student' ? students : facultyList).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
              </>
            )}
            <p className="text-xs text-muted" style={{ marginTop: 4 }}>Due date: 14 days from today ({new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)})</p>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowIssueModal(false)}>Cancel</button>
              <button id="library-issue-save" className="btn btn-primary" onClick={handleIssue} disabled={saving}>{saving ? 'Issuing…' : canManage ? 'Issue' : 'Request'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
