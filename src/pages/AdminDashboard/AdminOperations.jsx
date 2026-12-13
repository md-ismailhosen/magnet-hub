import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDownToLine, ArrowRight, BookOpen, Check, CircleDollarSign,
  FileImage, Filter, Globe, GraduationCap, ImagePlus, LoaderCircle,
  Newspaper, Search, Settings, ShieldCheck, Star, Users, WalletCards, X,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  deleteAdminReview, deleteBlogPost, getAdminOverview,
  getPaymentScreenshotUrl, getSiteSettings, listAdminEnrollments, listAdminReviews,
  listAdminStudents, listBlogPosts, listStudentEnrollmentHistory, removeCatalogImage,
  saveBlogPost, saveSiteSettings, setStudentAccountStatus, updateAdminEnrollment,
  updateAdminReview, uploadAdminImage,
} from '../../services/adminService'
import './AdminOperations.css'

const TABS = [
  ['overview', 'Overview'],
  ['courses', 'Courses'],
  ['enrollments', 'Enrollments'],
  ['students', 'Students'],
  ['blog', 'Blog'],
  ['reviews', 'Reviews'],
  ['settings', 'Website settings'],
]

const EMPTY_POST = { title: '', slug: '', category: 'Learning', excerpt: '', body: '', featured: false, published: false }
const CHART_COLORS = ['#d7a24a', '#5aab78', '#d86470']
const SETTINGS_FIELDS = [
  ['brand_name', 'Brand name'],
  ['contact_email', 'Contact email'],
  ['contact_phone', 'Contact phone'],
  ['whatsapp_number', 'WhatsApp number'],
  ['telegram_url', 'Telegram link'],
  ['facebook_url', 'Facebook link'],
  ['instagram_url', 'Instagram link'],
  ['youtube_url', 'YouTube link'],
  ['bkash_number', 'bKash account number'],
  ['nagad_number', 'Nagad account number'],
  ['rocket_number', 'Rocket account number'],
  ['announcement', 'Website announcement'],
]

function AdminOperations({ userId, courses }) {
  const shouldReduceMotion = useReducedMotion()
  const [searchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState(() => {
    const requestedTab = searchParams.get('tab')
    return TABS.some(([id]) => id === requestedTab) ? requestedTab : 'overview'
  })
  const [overview, setOverview] = useState(null)
  const [enrollments, setEnrollments] = useState([])
  const [students, setStudents] = useState([])
  const [posts, setPosts] = useState([])
  const [reviews, setReviews] = useState([])
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [enrollmentSearch, setEnrollmentSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [studentHistory, setStudentHistory] = useState({})
  const [expandedStudent, setExpandedStudent] = useState('')
  const [noteDrafts, setNoteDrafts] = useState({})
  const [screenshot, setScreenshot] = useState(null)
  const [postForm, setPostForm] = useState(EMPTY_POST)
  const [postFile, setPostFile] = useState(null)
  const [editingPostId, setEditingPostId] = useState('')
  const [settingsFile, setSettingsFile] = useState(null)
  const [revenueCurrency, setRevenueCurrency] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (activeTab === 'overview') {
        const result = await getAdminOverview()
        setOverview(result)
        if (result.revenueByCurrency.length) {
          setRevenueCurrency((current) => current || result.revenueByCurrency[0].currency)
        }
      } else if (activeTab === 'enrollments') {
        const result = await listAdminEnrollments()
        setEnrollments(result)
        setNoteDrafts(Object.fromEntries(result.map((item) => [item.id, item.admin_notes || ''])))
      } else if (activeTab === 'students') {
        setStudents(await listAdminStudents())
      } else if (activeTab === 'blog') {
        setPosts(await listBlogPosts())
      } else if (activeTab === 'reviews') {
        setReviews(await listAdminReviews())
      } else if (activeTab === 'settings') {
        setSettings(await getSiteSettings())
      }
    } catch (cause) {
      setError(cause.message || `Unable to load ${activeTab}.`)
    } finally {
      setLoading(false)
    }
  }, [activeTab])

  useEffect(() => { void loadData() }, [loadData])

  const runAction = async (action, successMessage, reload = true) => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(successMessage)
      if (reload) await loadData()
    } catch (cause) {
      setError(cause.message || 'The requested change could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const filteredEnrollments = useMemo(() => enrollments.filter((item) => {
    const search = enrollmentSearch.trim().toLowerCase()
    const matchesSearch = !search || [
      item.full_name, item.email, item.transaction_id, item.enrollment_reference,
    ].some((value) => value?.toLowerCase().includes(search))
    return matchesSearch
      && (!courseFilter || item.course_id === courseFilter)
      && (!paymentFilter || item.payment_method === paymentFilter)
      && (!statusFilter || item.status === statusFilter)
  }), [enrollments, enrollmentSearch, courseFilter, paymentFilter, statusFilter])

  const filteredStudents = useMemo(() => students.filter((student) => {
    const search = studentSearch.trim().toLowerCase()
    return !search || `${student.display_name || ''} ${student.email || ''}`.toLowerCase().includes(search)
  }), [students, studentSearch])

  const changeEnrollmentStatus = (item, status) => runAction(
    () => updateAdminEnrollment(item.id, status, noteDrafts[item.id], userId),
    `Enrollment ${item.enrollment_reference} ${status}.`,
  )

  const openScreenshot = async (item) => {
    setError('')
    try {
      const url = await getPaymentScreenshotUrl(item.payment_screenshot_path)
      setScreenshot({ url, reference: item.enrollment_reference })
    } catch (cause) {
      setError(cause.message || 'Unable to securely open the payment screenshot.')
    }
  }

  const toggleStudentHistory = async (studentId) => {
    if (expandedStudent === studentId) {
      setExpandedStudent('')
      return
    }
    setExpandedStudent(studentId)
    if (studentHistory[studentId]) return
    try {
      setStudentHistory((current) => ({ ...current, [studentId]: { loading: true, rows: [] } }))
      const rows = await listStudentEnrollmentHistory(studentId)
      setStudentHistory((current) => ({ ...current, [studentId]: { loading: false, rows } }))
    } catch (cause) {
      setStudentHistory((current) => ({ ...current, [studentId]: { loading: false, error: cause.message, rows: [] } }))
    }
  }

  const editPost = (post) => {
    setEditingPostId(post.id)
    setPostForm({ title: post.title, slug: post.slug, category: post.category || 'Learning', excerpt: post.excerpt || '', body: post.body || '', featured: Boolean(post.featured), published: post.published, publishedAt: post.published_at, featuredImagePath: post.featured_image_path || '' })
    setPostFile(null)
  }

  const submitPost = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    let uploadedPath = ''
    let databaseSaved = false
    let cleanupWarning = ''
    try {
      let featuredImagePath = postForm.featuredImagePath
      if (postFile) {
        uploadedPath = await uploadAdminImage('post-media', postFile, 'post-covers')
        featuredImagePath = uploadedPath
      }
      await saveBlogPost({ ...postForm, id: editingPostId, featuredImagePath })
      databaseSaved = true
      if (uploadedPath && postForm.featuredImagePath && !postForm.featuredImagePath.startsWith('community/') && !postForm.featuredImagePath.startsWith('post-covers/')) {
        try {
          await removeCatalogImage(postForm.featuredImagePath)
        } catch (cleanupError) {
          cleanupWarning = `Article saved, but the previous featured image could not be removed: ${cleanupError.message}`
        }
      }
      setPostForm(EMPTY_POST)
      setPostFile(null)
      setEditingPostId('')
      setNotice(cleanupWarning || (editingPostId ? 'Article updated.' : 'Article created.'))
      await loadData()
    } catch (cause) {
      if (uploadedPath && !databaseSaved) {
        try { await removeCatalogImage(uploadedPath, 'post-media') } catch (cleanupError) {
          setError(`${cause.message || 'Unable to save article.'} Image cleanup failed: ${cleanupError.message}`)
          setSaving(false)
          return
        }
      }
      setError(cause.message || 'Unable to save article.')
    } finally {
      setSaving(false)
    }
  }

  const submitSettings = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    let uploadedPath = ''
    let databaseSaved = false
    let cleanupWarning = ''
    try {
      let nextSettings = settings
      if (settingsFile) {
        uploadedPath = await uploadAdminImage('catalog-media', settingsFile, 'brand')
        nextSettings = { ...settings, logo_path: uploadedPath }
      }
      await saveSiteSettings(nextSettings)
      databaseSaved = true
      if (uploadedPath && settings.logo_path) {
        try {
          await removeCatalogImage(settings.logo_path)
        } catch (cleanupError) {
          cleanupWarning = `Settings saved, but the previous logo could not be removed: ${cleanupError.message}`
        }
      }
      setSettings(nextSettings)
      setSettingsFile(null)
      setNotice(cleanupWarning || 'Website settings updated.')
    } catch (cause) {
      if (uploadedPath && !databaseSaved) {
        try { await removeCatalogImage(uploadedPath) } catch (cleanupError) {
          setError(`${cause.message || 'Unable to save website settings.'} Image cleanup failed: ${cleanupError.message}`)
          setSaving(false)
          return
        }
      }
      setError(cause.message || 'Unable to save website settings.')
    } finally {
      setSaving(false)
    }
  }

  const deletePost = (post) => {
    if (!window.confirm(`Permanently delete "${post.title}"?`)) return
    runAction(async () => {
      try {
        await deleteBlogPost(post.id)
        const featuredMedia = post.media?.find((media) => media.media_url === post.featured_image_path)
        if (featuredMedia?.storage_bucket === 'catalog-media' && post.post_kind !== 'community') {
          await removeCatalogImage(post.featured_image_path)
        }
      } catch (cause) {
        if (cause.message?.startsWith('Post deleted,')) await loadData()
        throw cause
      }
    }, 'Article deleted.')
  }

  const activeCurrencyChart = overview?.revenueChartByCurrency?.find((item) => item.currency === revenueCurrency)
  const money = (amount, currency) => new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount)

  return (
    <section className="admin-operations">
      <nav className="admin-ops-tabs" aria-label="Admin management sections">
        {TABS.map(([id, label]) => <button type="button" className={activeTab === id ? 'active' : ''} key={id} onClick={() => { setActiveTab(id); setError(''); setNotice('') }}>{label}</button>)}
      </nav>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="admin-ops-notice" role="status">{notice}</p>}
      {loading ? <p className="loading-state"><LoaderCircle className="spin" /> Loading {activeTab}…</p> : (
        <>
          {activeTab === 'overview' && overview && (
            <div className="admin-ops-content">
              <div className="admin-overview-cards">
                {[
                  [Users, 'Total students', overview.studentCount],
                  [BookOpen, 'Total courses', overview.courseCount],
                  [GraduationCap, 'Total enrollments', overview.enrollmentCount],
                  [WalletCards, 'Pending payments', overview.pendingCount],
                  [ShieldCheck, 'Approved', overview.approvedCount],
                  [X, 'Rejected', overview.rejectedCount],
                  [CircleDollarSign, 'Approved revenue', overview.revenueByCurrency.length ? overview.revenueByCurrency.map((item) => money(item.amount, item.currency)).join(' · ') : money(0, 'USD')],
                ].map(([Icon, label, value]) => <article className="admin-overview-card" key={label}><span><Icon size={18} /></span><div><small>{label}</small><strong>{value}</strong></div></article>)}
              </div>
              <div className="admin-chart-grid">
                <section className="admin-ops-panel">
                  <div className="admin-ops-panel-heading"><div><span className="eyebrow dark">Approved payments</span><h2>Revenue over time</h2></div>
                    <select aria-label="Revenue chart currency" value={revenueCurrency} onChange={(event) => setRevenueCurrency(event.target.value)}>{overview.revenueByCurrency.map((item) => <option key={item.currency} value={item.currency}>{item.currency}</option>)}</select>
                  </div>
                  <div className="admin-chart">{activeCurrencyChart?.data.length
                    ? <ResponsiveContainer width="100%" height="100%"><BarChart data={activeCurrencyChart.data}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis /><Tooltip formatter={(value) => money(value, revenueCurrency || 'USD')} /><Bar dataKey="revenue" fill="#6554cf" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
                    : <p className="admin-ops-empty">Approved payments will appear here.</p>}</div>
                </section>
                <section className="admin-ops-panel">
                  <div className="admin-ops-panel-heading"><div><span className="eyebrow dark">Enrollment review</span><h2>Payment statuses</h2></div><span className="admin-chart-hint">Select a segment to filter requests</span></div>
                  <div className="admin-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={overview.statusChart} dataKey="value" nameKey="name" innerRadius={55} outerRadius={94} paddingAngle={4} onClick={(entry) => { setStatusFilter(entry.name.toLowerCase()); setActiveTab('enrollments') }}>{overview.statusChart.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index]} cursor="pointer" />)}</Pie><Tooltip /><Legend /></PieChart></ResponsiveContainer></div>
                </section>
              </div>
            </div>
          )}

          {activeTab === 'courses' && (
            <div className="admin-ops-panel admin-course-shortcuts">
              <div><span className="eyebrow dark">Course catalog</span><h2>Manage courses and curriculum</h2><p>Create or update course details, upload thumbnails, manage modules and lessons, and control publication.</p></div>
              <div>
                <button type="button" className="btn btn-primary" onClick={() => document.getElementById('course-management')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Course details <ArrowRight size={15} /></button>
                <button type="button" className="admin-light-button" onClick={() => document.getElementById('curriculum-management')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Modules and lessons <ArrowRight size={14} /></button>
              </div>
            </div>
          )}

          {activeTab === 'enrollments' && (
            <div className="admin-ops-content">
              <div className="admin-ops-toolbar">
                <label className="admin-ops-search"><Search size={16} /><input value={enrollmentSearch} onChange={(event) => setEnrollmentSearch(event.target.value)} placeholder="Search name, email, transaction, reference" /></label>
                <label><Filter size={15} /><select aria-label="Filter by course" value={courseFilter} onChange={(event) => setCourseFilter(event.target.value)}><option value="">All courses</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
                <select aria-label="Filter by payment method" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option value="">All payment methods</option>{['bKash', 'Nagad', 'Rocket'].map((method) => <option key={method}>{method}</option>)}</select>
                <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All statuses</option>{['pending', 'approved', 'rejected'].map((status) => <option key={status}>{status}</option>)}</select>
              </div>
              <div className="admin-ops-panel admin-enrollments-list">
                {filteredEnrollments.length ? filteredEnrollments.map((item) => (
                  <article className="admin-enrollment-row" key={item.id}>
                    <div className="admin-enrollment-heading">
                      <div><span className={`admin-status-dot ${item.status}`} /><strong>{item.full_name}</strong><small>{item.email} · {item.whatsapp_number}</small></div>
                      <span className={`admin-status ${item.status}`}>{item.status}</span>
                    </div>
                    <div className="admin-enrollment-details">
                      <span><b>Course</b>{item.course_title}</span><span><b>Payment</b>{item.payment_method}</span>
                      <span><b>Amount</b>{money(Number(item.amount || 0) / 100, item.currency || 'USD')}</span>
                      <span><b>Transaction ID</b><code>{item.transaction_id}</code></span>
                      <span><b>Reference</b><code>{item.enrollment_reference}</code></span>
                      <span><b>Submitted</b>{new Date(item.created_at).toLocaleString()}</span>
                    </div>
                    <div className="admin-enrollment-actions">
                      <button type="button" className="admin-light-button" onClick={() => openScreenshot(item)}><FileImage size={15} /> View private screenshot</button>
                      <label className="admin-note-input">Admin notes<textarea rows="2" value={noteDrafts[item.id] || ''} onChange={(event) => setNoteDrafts((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Internal note or student follow-up" /></label>
                      <div className="admin-action-buttons">
                        <button type="button" className="admin-approve-button" disabled={saving || item.status === 'approved'} onClick={() => changeEnrollmentStatus(item, 'approved')}><Check size={14} /> Approve</button>
                        <button type="button" className="admin-reject-button" disabled={saving || item.status === 'rejected'} onClick={() => changeEnrollmentStatus(item, 'rejected')}><X size={14} /> Reject</button>
                        <button type="button" className="admin-light-button" disabled={saving} onClick={() => changeEnrollmentStatus(item, item.status)}>Save note</button>
                      </div>
                    </div>
                  </article>
                )) : <p className="admin-ops-empty">No enrollment requests match these filters.</p>}
              </div>
            </div>
          )}

          {activeTab === 'students' && (
            <div className="admin-ops-content admin-ops-panel">
              <label className="admin-ops-search"><Search size={16} /><input value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Search by student name or email" /></label>
              <div className="admin-student-list">{filteredStudents.map((student) => {
                const history = studentHistory[student.id]
                return <article className="admin-student-item" key={student.id}>
                  <div className="admin-student-summary">
                    <div className="admin-student-avatar"><Users size={18} /></div>
                    <div className="admin-student-info"><strong>{student.display_name || 'Student'}</strong><span>{student.email || student.id}</span><small>Joined {new Date(student.created_at).toLocaleDateString()}</small></div>
                    <span className={`admin-status ${student.account_status === 'active' ? 'approved' : 'rejected'}`}>{student.account_status}</span>
                    <button className="admin-light-button" type="button" onClick={() => toggleStudentHistory(student.id)}>Enrollment history</button>
                    <button className="admin-light-button" type="button" disabled={saving} onClick={() => runAction(() => setStudentAccountStatus(student.id, student.account_status === 'active' ? 'suspended' : 'active'), `Student account ${student.account_status === 'active' ? 'suspended' : 'restored'}.`)}>{student.account_status === 'active' ? 'Suspend access' : 'Restore access'}</button>
                  </div>
                  {expandedStudent === student.id && <div className="admin-student-history">
                    {history?.loading ? <p>Loading enrollment history…</p> : history?.error ? <p className="field-error" role="alert">{history.error}</p> : history?.rows?.length
                      ? history.rows.map((row) => <div key={`${row.source}-${row.enrollment_reference}`}><strong>{row.course_title}</strong><span>{row.source} · {row.status} · {money(Number(row.amount || 0) / 100, row.currency || 'USD')}</span><small>{row.enrollment_reference} · {new Date(row.created_at).toLocaleDateString()}</small></div>)
                      : <p>No enrollment history for this student.</p>}
                  </div>}
                </article>
              })}
              {!filteredStudents.length && <p className="admin-ops-empty">No students found.</p>}
              </div>
            </div>
          )}

          {activeTab === 'blog' && (
            <div className="admin-ops-content admin-blog-layout">
              <form className="admin-ops-panel admin-blog-form" onSubmit={submitPost}>
                <div className="admin-ops-panel-heading"><div><span className="eyebrow dark">Editorial</span><h2>{editingPostId ? 'Edit article' : 'Create article'}</h2></div></div>
                <label>Article title<input required minLength="3" value={postForm.title} onChange={(event) => setPostForm((current) => ({ ...current, title: event.target.value }))} /></label>
                <label>SEO URL slug<input value={postForm.slug} onChange={(event) => setPostForm((current) => ({ ...current, slug: event.target.value }))} placeholder="Generated from the title if blank" /><small>Article URL: /blog/{postForm.slug || 'your-article-title'}</small></label>
                <label>Category<input required value={postForm.category} onChange={(event) => setPostForm((current) => ({ ...current, category: event.target.value }))} placeholder="e.g. Digital marketing" /></label>
                <label>Excerpt<textarea rows="2" value={postForm.excerpt} onChange={(event) => setPostForm((current) => ({ ...current, excerpt: event.target.value }))} /></label>
                <label>Article content<textarea rows="9" required value={postForm.body} onChange={(event) => setPostForm((current) => ({ ...current, body: event.target.value }))} /></label>
                <label className="admin-image-upload"><ImagePlus size={17} /> Featured image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPostFile(event.target.files?.[0] || null)} />{postFile && <small>{postFile.name}</small>}</label>
                <label className="admin-check-label"><input type="checkbox" checked={postForm.featured} onChange={(event) => setPostForm((current) => ({ ...current, featured: event.target.checked }))} /> Feature article on the blog</label>
                <label className="admin-check-label"><input type="checkbox" checked={postForm.published} onChange={(event) => setPostForm((current) => ({ ...current, published: event.target.checked }))} /> Publish article</label>
                <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editingPostId ? 'Save article' : 'Create article'}</button>
                {editingPostId && <button className="admin-light-button" type="button" onClick={() => { setEditingPostId(''); setPostForm(EMPTY_POST); setPostFile(null) }}>Cancel edit</button>}
              </form>
              <section className="admin-ops-panel">
                <div className="admin-ops-panel-heading"><div><span className="eyebrow dark">Content library</span><h2>Articles</h2></div><Link className="admin-blog-manager-link" to="/admin/blog">Open blog manager <ArrowRight size={14} /></Link></div>
                <div className="admin-post-list">{posts.map((post) => <article key={post.id}>
                  {post.video_url ? <video src={post.video_url} controls preload="metadata" /> : post.featured_image_path ? <img src={post.featured_image_url || supabasePublicImage(post.featured_image_path)} alt="" /> : <span className="admin-post-placeholder"><Newspaper size={18} /></span>}
                  <div><strong>{post.title}</strong><small>/{post.slug} · {post.category} · {post.featured ? 'Featured · ' : ''}{post.published ? 'Published' : 'Draft'}</small><p>{post.excerpt}</p></div>
                  <button type="button" onClick={() => editPost(post)}>Edit</button><button type="button" className="admin-danger-link" onClick={() => deletePost(post)}>Delete</button>
                </article>)}
                {!posts.length && <p className="admin-ops-empty">No articles created yet.</p>}</div>
              </section>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="admin-ops-content admin-ops-panel">
              <div className="admin-ops-panel-heading"><div><span className="eyebrow dark">Moderation</span><h2>Course reviews</h2></div><Star size={18} /></div>
              <div className="admin-review-list">{reviews.map((review) => <article key={review.id}>
                <div className="admin-review-header"><div><strong>{review.student_name}</strong><span>{review.courses?.title || 'Course unavailable'} · {new Date(review.created_at).toLocaleDateString()}</span></div><span className={`admin-status ${review.status}`}>{review.status}</span></div>
                <div className="admin-review-stars">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</div>
                <p>{review.body}</p>
                <label className="admin-note-input">Admin notes<textarea rows="2" value={noteDrafts[`review-${review.id}`] ?? review.admin_notes ?? ''} onChange={(event) => setNoteDrafts((current) => ({ ...current, [`review-${review.id}`]: event.target.value }))} /></label>
                <div className="admin-action-buttons">
                  <button type="button" className="admin-approve-button" disabled={saving} onClick={() => runAction(() => updateAdminReview(review.id, 'approved', noteDrafts[`review-${review.id}`] ?? review.admin_notes), 'Review approved.')}>Approve</button>
                  <button type="button" className="admin-reject-button" disabled={saving} onClick={() => runAction(() => updateAdminReview(review.id, 'rejected', noteDrafts[`review-${review.id}`] ?? review.admin_notes), 'Review rejected.')}>Reject</button>
                  <button type="button" className="admin-light-button" disabled={saving} onClick={() => runAction(() => deleteAdminReview(review.id), 'Review deleted.')}>Delete</button>
                </div>
              </article>)}
              {!reviews.length && <p className="admin-ops-empty">No reviews have been submitted.</p>}</div>
            </div>
          )}

          {activeTab === 'settings' && settings && (
            <form className="admin-ops-content admin-ops-panel admin-settings-form" onSubmit={submitSettings}>
              <div className="admin-ops-panel-heading"><div><span className="eyebrow dark">Brand & operations</span><h2>Website settings</h2></div><Settings size={19} /></div>
              <label className="admin-image-upload"><Globe size={17} /> Website logo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setSettingsFile(event.target.files?.[0] || null)} />{settingsFile && <small>{settingsFile.name}</small>}{settings.logo_path && <small>Current logo is configured</small>}</label>
              <div className="admin-settings-grid">{SETTINGS_FIELDS.map(([key, label]) => <label key={key}>{label}{key === 'announcement'
                ? <textarea rows="3" value={settings[key] || ''} onChange={(event) => setSettings((current) => ({ ...current, [key]: event.target.value }))} />
                : <input value={settings[key] || ''} onChange={(event) => setSettings((current) => ({ ...current, [key]: event.target.value }))} />}</label>)}</div>
              <p className="admin-settings-note">Payment account numbers and support links are visible to website visitors. Do not enter private account credentials.</p>
              <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save website settings'}</button>
            </form>
          )}
        </>
      )}
      <AnimatePresence initial={false}>
        {screenshot && <motion.div
          className="admin-image-modal"
          role="presentation"
          key="payment-screenshot-modal"
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
          onMouseDown={(event) => { if (event.target === event.currentTarget) setScreenshot(null) }}
        >
        <motion.section
          role="dialog"
          aria-modal="true"
          aria-label={`Payment screenshot ${screenshot.reference}`}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.99 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: "easeOut" }}
        >
          <div className="admin-image-modal-heading"><strong>Payment screenshot · {screenshot.reference}</strong><button type="button" aria-label="Close screenshot" onClick={() => setScreenshot(null)}><X size={18} /></button></div>
          <a href={screenshot.url} target="_blank" rel="noreferrer" className="admin-download-link"><ArrowDownToLine size={14} /> Open secure image link</a>
          <img src={screenshot.url} alt={`Private payment screenshot for ${screenshot.reference}`} />
        </motion.section>
        </motion.div>}
      </AnimatePresence>
    </section>
  )
}

function supabasePublicImage(path) {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL
  if (!baseUrl || !path) return ''
  return `${baseUrl}/storage/v1/object/public/catalog-media/${path.split('/').map(encodeURIComponent).join('/')}`
}

export default AdminOperations
