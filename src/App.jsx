import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowRight, ArrowDown, ArrowUp, BadgeCheck, BarChart3, BookOpen, Bookmark, BriefcaseBusiness,
  Check, ChevronRight, Clock3, FileText, Flame, GraduationCap, Hash,
  Copy, Heart, ImagePlus, LayoutDashboard, Link2, LoaderCircle, Menu, Pencil, Search, Send, Share2,
  Smile, Sparkles, Star, TrendingUp, Users, UsersRound, Video, X, Zap,
  Globe2, LockKeyhole, LogOut, Eye, EyeOff, Bell, CircleHelp,
  Settings, UserRound, WalletCards, RefreshCw
} from 'lucide-react'

import { AuthProvider, useAuth } from './context/AuthProvider'
import { CPA_CURRICULUM, SAMPLE_COURSES, TOPICS } from './data/courses'
import { createCourse, createCourseModule, createCourseModules, createLesson, deleteCourseModule, deleteLearningMedia, getCourse, getCourseLessons, getLearnerCourses, getLearnerEnrollmentApplications, getLearningMediaUrl, listCourseModules, listCourses, markLessonComplete, setCoursePublished, updateCourse, updateCourseModule, uploadLearningMedia } from './services/courseService'
import { deleteBlogPost, deleteCourseRecord, EMPTY_SITE_SETTINGS, getPublishedBlogPost, getSiteSettings, listPublishedBlogPosts, removeCatalogImage, uploadAdminImage } from './services/adminService'
import { createCommunityPostComment, createPost, deleteCommunityPost, deleteCommunityPostComment, getCommunityMediaType, listCommunityPostComments, recordCommunityPostShare, saveCommunityPost, setBlogPostSaved, setCommunityCommentLiked, setCommunityPostLiked, updateCommunityPostComment, validateCommunityMediaFile, withCommunityMediaUrls } from './services/blogService'
import { blogHtmlToText } from './utils/blogContent'
import { isSupabaseConfigured, requireSupabase, supabase, supabaseConfigurationError } from './lib/supabase'
import { logFirebasePageView } from './lib/firebase'
import PageMetadata from './components/common/PageMetadata.jsx'
import BlogLayout from './components/blog/BlogLayout.jsx'
import BlogSidebar from './components/blog/BlogSidebar.jsx'
import CategoryFilter from './components/blog/CategoryFilter.jsx'
import CreatePostComposer from './components/blog/CreatePostComposer.jsx'
import CreatePostModal from './components/blog/CreatePostModal.jsx'
import RichTextEditor, { RichText as SanitizedBlogRichText } from './components/blog/RichTextEditor.jsx'
import MediaPreview from './components/blog/MediaPreview.jsx'
import MediaUploader from './components/blog/MediaUploader.jsx'
import PostCard from './components/blog/PostCard.jsx'
import PostMenu from './components/blog/PostMenu.jsx'
import PostActions from './components/blog/PostActions.jsx'
import PostFeed from './components/blog/PostFeed.jsx'
import PostGallery from './components/blog/PostGallery.jsx'
import CommentItem from './components/blog/CommentItem.jsx'
import CommentSection from './components/blog/CommentSection.jsx'
import useBlogFeed from './hooks/useBlogFeed.js'
import './components/layout/AppLayout.css'
import './pages/Blog/BlogPage.css'

const CURRENT_YEAR = new Date().getFullYear()
import { AnimatedButton, AnimatedLink } from './components/common/AnimatedControls.jsx'

const HomePage = lazy(() => import('./pages/Home/HomePage.jsx'))
const CourseDetailsPage = lazy(() => import('./pages/CourseDetails/CourseDetailsPage.jsx'))
const AboutPage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.AboutPage })))
const ContactPage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.ContactPage })))
const CoursesPage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.CoursesPage })))
const NotFoundPage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.NotFoundPage })))
const PaymentGuidePage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.PaymentGuidePage })))
const PrivacyPolicyPage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.PrivacyPolicyPage })))
const SuccessStoriesPage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.SuccessStoriesPage })))
const TermsPage = lazy(() => import('./pages/PublicPages.jsx').then((pages) => ({ default: pages.TermsPage })))
const AdminOperations = lazy(() => import('./pages/AdminDashboard/AdminOperations.jsx'))
const BlogManagement = lazy(() => import('./components/blog/BlogAdminDashboard.jsx'))
const coursePath = (course) => `/courses/${encodeURIComponent(course.slug || course.id)}`

function publicCatalogImage(path) {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL
  if (!baseUrl || !path) return ''
  return `${baseUrl}/storage/v1/object/public/catalog-media/${path.split('/').map(encodeURIComponent).join('/')}`
}

function safeExternalUrl(value) {
  if (!value) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}

async function optimizeBlogImage(file) {
  if (file.size > 30 * 1024 * 1024) throw new Error('Choose an image smaller than 30 MB to optimize it safely.')
  if (typeof createImageBitmap !== 'function') throw new Error('This browser cannot optimize images. Try a newer browser.')
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 2000 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to prepare the image for upload.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82))
    if (!blob) throw new Error('Unable to optimize this image. Try another file.')
    if (blob.size >= file.size) return file
    const baseName = file.name.replace(/\.[^.]+$/, '')
    return new File([blob], `${baseName}.webp`, { type: 'image/webp', lastModified: Date.now() })
  } finally {
    image.close()
  }
}

function BlogPostLinkPreview({ post }) {
  const url = safeExternalUrl(post.link_url)
  if (!url) return null
  const host = new URL(url).hostname
  const thumbnail = safeExternalUrl(post.link_thumbnail_url)
  return <a className="blog-link-preview" href={url} target="_blank" rel="noreferrer">
    {thumbnail && <img src={thumbnail} alt="" loading="lazy" />}
    <span><small>{host}</small><strong>{post.link_title || host}</strong>
      {post.link_description && <span>{post.link_description}</span>}
      {!post.link_description && <span>{url}</span>}
    </span>
    <ArrowRight size={15} />
  </a>
}

class RouteErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    console.error('Route rendering failed.', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="page-shell">
          <div className="container empty-state" role="alert">
            <h1>This page could not be loaded.</h1>
            <p>Please try again or return to the home page.</p>
            <button className="btn btn-primary" type="button" onClick={() => this.setState({ hasError: false })}>Try again</button>
            <Link to="/" className="btn btn-light">Go home</Link>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}

function RouteLoadingFallback() {
  return (
    <main className="page-shell route-loading" aria-busy="true">
      <div className="container" role="status">
        <span className="route-loading-line" />
        <span className="route-loading-line short" />
        <span className="route-loading-card" />
        <span className="sr-only">Loading page…</span>
      </div>
    </main>
  )
}

function Logo({ settings }) {
  const [available, setAvailable] = useState(true)
  const imagePath = settings?.logo_path ? publicCatalogImage(settings.logo_path) : '/images/magnethub-logo.png'
  useEffect(() => { setAvailable(true) }, [imagePath])
  return (
    <Link to="/" className="logo" aria-label={`${settings?.brand_name || 'MagnetHub'} home`}>
      {available && (
        <img
          src={imagePath}
          alt={settings?.brand_name || 'MagnetHub'}
          onError={() => setAvailable(false)}
        />
      )}
      {!available && <span className="logo-pending-label">{settings?.brand_name || 'MagnetHub'}</span>}
    </Link>
  )
}

function Header({ menuOpen, setMenuOpen, siteSettings }) {
  const { user, profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [signOutError, setSignOutError] = useState('')

  const handleSignOut = async () => {
    try {
      await signOut()
      setSignOutError('')
      navigate('/')
    } catch (error) {
      setSignOutError(error.message || 'Unable to sign out.')
    }
  }

  return (
    <header className="site-header">
      <div className="container nav-wrap">
        <Logo settings={siteSettings} />
        <nav className={menuOpen ? 'main-nav open' : 'main-nav'} aria-label="Primary navigation">
          <Link to="/" onClick={() => setMenuOpen(false)}>Home</Link>
          <Link to="/courses" onClick={() => setMenuOpen(false)}>Courses</Link>
          <Link to="/about" onClick={() => setMenuOpen(false)}>About</Link>
          <Link to="/success-stories" onClick={() => setMenuOpen(false)}>Success Stories</Link>
          <Link to="/blog" onClick={() => setMenuOpen(false)}>Blog</Link>
          <Link to="/contact" onClick={() => setMenuOpen(false)}>Contact</Link>
          {!user && <div className="mobile-nav-auth"><Link to="/login" onClick={() => setMenuOpen(false)}>Login</Link><Link to="/catalog" onClick={() => setMenuOpen(false)}>Enroll Now <ArrowRight size={14} /></Link></div>}
          {user && <NavLink to="/student/dashboard">My learning</NavLink>}
          {user && profile?.role === 'admin' && profile?.account_status === 'active' && <NavLink to="/admin/dashboard">Admin</NavLink>}
        </nav>
        <div className="nav-actions">
          {user
            ? <button className="btn btn-ghost" onClick={handleSignOut}><LogOut size={15} /> Sign out</button>
            : <Link to="/login" className="btn btn-ghost">Login</Link>}
          {!user && <Link to="/catalog" className="btn btn-primary">Enroll Now <ArrowRight size={16} /></Link>}
          <AnimatedButton className="menu-button" aria-label="Toggle menu" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X /> : <Menu />}
          </AnimatedButton>
        </div>
      </div>
      {signOutError && <p className="header-error" role="alert">{signOutError}</p>}
    </header>
  )
}

function CourseCard({ course }) {
  const shouldReduceMotion = useReducedMotion()
  return (
    <motion.article
      className="course-card"
      whileHover={shouldReduceMotion ? undefined : { y: -5 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
    >
      <Link to={coursePath(course)} className="course-visual-wrap" aria-label={`View ${course.title}`}>
        <div className={`course-visual ${course.accent}`}>
          {course.imageUrl ? <img className="course-image" src={course.imageUrl} alt="" loading="lazy" /> : <>
            <div className="visual-grid" />
            {course.accent === 'indigo' && <><span className="orbit orbit-a" /><span className="orbit orbit-b" /><BriefcaseBusiness className="visual-icon" /></>}
            {course.accent === 'violet' && <><Sparkles className="visual-icon" /><span className="visual-chip chip-a">AI</span><span className="visual-chip chip-b">Automate</span></>}
            {course.accent === 'blue' && <><TrendingUp className="visual-icon" /><span className="visual-bars" /></>}
            {course.accent === 'green' && <><Globe2 className="visual-icon" /><span className="visual-chip chip-a">SEO</span></>}
            {course.accent === 'navy' && <><LayoutDashboard className="visual-icon" /><span className="visual-chip chip-a">Web</span></>}
            {course.accent === 'pink' && <><BarChart3 className="visual-icon" /><span className="visual-chip chip-a">Ads</span></>}
          </>}
        </div>
      </Link>
      <div className="course-body">
        <span className="topic-label">{course.topic}</span>
        <Link to={coursePath(course)}><h3>{course.title}</h3></Link>
        <p>{course.subtitle}</p>
        <div className="course-meta">
          <span><Clock3 size={14} /> {course.duration}</span>
          <span><BookOpen size={14} /> {course.lessons} lessons</span>
          {course.rating && <span className="rating"><Star size={14} fill="currentColor" /> {course.rating}</span>}
        </div>
        <div className="course-footer">
          <div><span className="from">{course.isSample ? 'Preview price' : 'One-time'}</span> <strong>${Number(course.price).toFixed(0)}</strong></div>
          <Link to={coursePath(course)} className="round-link" aria-label={`Open ${course.title}`}><ChevronRight size={18} /></Link>
        </div>
      </div>
    </motion.article>
  )
}

function useCourseList(includeUnpublished = false) {
  const [courses, setCourses] = useState(isSupabaseConfigured ? [] : SAMPLE_COURSES)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listCourses({ includeUnpublished })
      .then((result) => {
        if (active) setCourses(result)
      })
      .catch((cause) => {
        if (active) setError(cause.message || 'Unable to load courses.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [includeUnpublished, revision])

  return { courses, loading, error, refresh: () => setRevision((value) => value + 1) }
}

function PreviewNotice() {
  if (isSupabaseConfigured) return null
  return (
    <div className="preview-notice" role="status">
      Preview catalog: courses and prices shown are sample content. Configure Supabase to publish your real catalog.
    </div>
  )
}

function Home({ siteSettings }) {
  const { courses, loading, error } = useCourseList()
  const [posts, setPosts] = useState([])
  const [postsError, setPostsError] = useState('')
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    listPublishedBlogPosts()
      .then((result) => { if (active) setPosts(result) })
      .catch((cause) => { if (active) setPostsError(cause.message || 'Unable to load published articles.') })
    return () => { active = false }
  }, [])
  return <>
    <PageMetadata title="MagnetHub — Connect · Freelance · Grow" description="Explore practical courses in digital marketing, freelancing, and AI-powered skills with MagnetHub." path="/" />
    <HomePage courses={courses} loading={loading} error={error} siteSettings={siteSettings} posts={posts} postsError={postsError} />
  </>
}

function BlogArticle() {
  const { slug } = useParams()
  const [post, setPost] = useState(null)
  const [relatedPosts, setRelatedPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setPost(null)
    setRelatedPosts([])
    setLoading(true)
    setError('')
    Promise.all([
      getPublishedBlogPost(slug),
      listPublishedBlogPosts({ all: true }),
    ])
      .then(([result, allPosts]) => {
        if (!active) return
        if (!result) {
          setError('Article not found.')
          return
        }
        setPost(result)
        const related = allPosts.filter((item) => item.id !== result.id)
        const sameCategory = related.filter((item) => item.category === result.category)
        setRelatedPosts([...sameCategory, ...related.filter((item) => item.category !== result.category)].slice(0, 3))
      })
      .catch((cause) => { if (active) setError(cause.message || 'Unable to load this article.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug])
  if (loading) return <main className="page-shell"><p className="loading-state"><LoaderCircle className="spin" /> Loading article…</p></main>
  if (error || !post) return <main className="page-shell"><div className="container inline-error" role="alert">{error || 'Article not found.'}<Link to="/blog"> Browse all articles</Link></div></main>
  const articleDescription = (post.excerpt || post.body || '').slice(0, 160) || 'Explore practical learning guides from MagnetHub.'
  return <>
    <PageMetadata
      title={`${post.title} | MagnetHub`}
      description={articleDescription}
      path={`/blog/${encodeURIComponent(post.slug)}`}
      type="article"
      image={post.featured_image_url || (post.featured_image_path ? publicCatalogImage(post.featured_image_path) : '')}
    />
    <main className="page-shell admin-public-article">
    <article className="container">
      <nav className="blog-breadcrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><span>/</span><Link to="/blog">Blog</Link><span>/</span><span>{post.category || 'Learning'}</span></nav>
      <PostGallery post={post} className="blog-article-gallery" />
      {post.video_path && <video className="blog-article-video" src={post.video_url || publicCatalogImage(post.video_path)} controls preload="metadata">Your browser does not support embedded video.</video>}
      <div className="article-heading-meta"><span className="blog-category-pill">{post.category || 'Learning'}</span><time dateTime={post.published_at}>{post.published_at ? new Date(post.published_at).toLocaleDateString() : ''}</time></div>
      <h1>{post.title}</h1>
      {post.excerpt && <p className="admin-article-excerpt">{post.excerpt}</p>}
      <SanitizedBlogRichText value={post.body} className="admin-article-body blog-rich-content" />
      <BlogPostLinkPreview post={post} />
    </article>
    {relatedPosts.length > 0 && <section className="blog-related container">
      <div className="blog-section-heading"><div><span className="eyebrow dark">Keep learning</span><h2>Related articles</h2></div><Link to="/blog">All articles <ArrowRight size={15} /></Link></div>
      <div className="blog-card-grid">{relatedPosts.map((item, index) => <BlogPostCard key={item.id} post={item} index={index} />)}</div>
    </section>}
    </main>
  </>
}

function BlogPostCard({ post, index = 0 }) {
  const summary = post.excerpt || 'Explore practical ideas and learning tips in this MagnetHub guide.'
  return (
    <article className="blog-card">
      <Link to={`/blog/${encodeURIComponent(post.slug)}`} className="blog-card-image" aria-label={`Read ${post.title}`}>
        {post.featured_image_path
          ? <img src={post.featured_image_url || publicCatalogImage(post.featured_image_path)} alt="" loading="lazy" />
          : <div className={`blog-card-placeholder blog-card-placeholder-${(index % 3) + 1}`}><BookOpen size={29} /></div>}
      </Link>
      <div className="blog-card-copy">
        <div className="blog-card-meta"><span className="blog-category-pill">{post.category || 'Learning'}</span>{post.featured && <span className="blog-featured-label">Featured</span>}</div>
        <h3><Link to={`/blog/${encodeURIComponent(post.slug)}`}>{post.title}</Link></h3>
        <p>{summary}</p>
        <div className="blog-card-footer"><time>{post.published_at ? new Date(post.published_at).toLocaleDateString() : ''}</time><Link to={`/blog/${encodeURIComponent(post.slug)}`}>Read article <ArrowRight size={14} /></Link></div>
      </div>
    </article>
  )
}

function BlogAvatar({ name, source = '', small = false }) {
  return (
    <span className={`blog-avatar${small ? ' small' : ''}`} aria-hidden="true">
      <span>{name.slice(0, 1).toLocaleUpperCase()}</span>
      {source && <img src={source} alt="" onError={(event) => event.currentTarget.remove()} />}
    </span>
  )
}

function BlogComposerModal({
  authorName,
  authorAvatar,
  categories,
  draft,
  setDraft,
  imageItems,
  setImageItems,
  videoItem,
  setVideoItem,
  uploadProgress,
  saving,
  editing,
  error,
  onClose,
  onSubmit,
}) {
  const shouldReduceMotion = useReducedMotion()
  const titleInputRef = useRef(null)
  const [showCategoryPicker, setShowCategoryPicker] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [showLinkInput, setShowLinkInput] = useState(Boolean(draft.linkUrl))
  const [showPreview, setShowPreview] = useState(false)
  const [optimizing, setOptimizing] = useState(false)
  const [emojiInsertion, setEmojiInsertion] = useState(null)

  useEffect(() => {
    titleInputRef.current?.focus()
  }, [editing])

  useEffect(() => {
    const handleKeyDown = (event) => { if (event.key === 'Escape' && !saving) onClose() }
    window.addEventListener('keydown', handleKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose, saving])

  const selectFiles = async (files) => {
    if (!files.length || saving || optimizing) return
    setOptimizing(true)
    try {
      const preparedImages = []
      let preparedVideo = null
      for (const file of files) {
        const type = getCommunityMediaType(file)
        if (type === 'image') {
          const optimized = await optimizeBlogImage(file)
          validateCommunityMediaFile(optimized)
          preparedImages.push({ id: crypto.randomUUID(), file: optimized, path: '', url: '' })
        } else {
          validateCommunityMediaFile(file)
          if (preparedVideo) throw new Error('Choose one video per post.')
          preparedVideo = { id: crypto.randomUUID(), file, path: '', url: '' }
        }
      }
      if (imageItems.length + preparedImages.length > 8) throw new Error('A post can include up to 8 images.')
      if (videoItem && preparedVideo) throw new Error('Remove the current video before choosing another.')
      setImageItems((current) => [...current, ...preparedImages])
      if (preparedVideo) setVideoItem(preparedVideo)
      setDraft((current) => ({ ...current, mediaError: '' }))
    } catch (cause) {
      setDraft((current) => ({ ...current, mediaError: cause.message || 'Unable to prepare this attachment.' }))
    } finally {
      setOptimizing(false)
    }
  }

  const chooseFiles = (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    void selectFiles(files)
  }

  const removeImage = (index) => setImageItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
  const moveImage = (index, direction) => setImageItems((current) => {
    const target = index + direction
    if (target < 0 || target >= current.length) return current
    const ordered = [...current]
    ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
    return ordered
  })

  const setLinkUrl = (value) => {
    let title = draft.linkTitle
    if (!title && value) {
      try { title = new URL(value).hostname } catch { title = '' }
    }
    setDraft((current) => ({ ...current, linkUrl: value, linkTitle: current.linkTitle || title }))
  }

  const insertEmoji = (emoji) => {
    setEmojiInsertion({ value: emoji, id: crypto.randomUUID() })
    setShowEmojiPicker(false)
  }

  const previewPost = {
    title: draft.title,
    link_url: draft.linkUrl,
    link_title: draft.linkTitle,
    link_description: draft.linkDescription,
    link_thumbnail_url: draft.linkThumbnailUrl,
  }

  return (
    <CreatePostModal open onClose={onClose} disabled={saving}>
      <motion.section
        className="blog-composer-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="blog-composer-modal-title"
        initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 10, scale: shouldReduceMotion ? 1 : 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: shouldReduceMotion ? 0 : 6, scale: 1 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
      >
        <header className="blog-modal-header"><h2 id="blog-composer-modal-title">{editing ? 'Edit your post' : 'Create a post'}</h2><button type="button" className="blog-modal-close" onClick={onClose} aria-label="Close composer" disabled={saving}><X size={19} /></button></header>
        <div className="blog-modal-content">
          <div className="blog-modal-author"><BlogAvatar name={authorName} source={authorAvatar} /><div><strong>{authorName}</strong><span>Posting to the MagnetHub community</span></div></div>
          <label className="blog-composer-title"><span className="sr-only">Post title</span><input ref={titleInputRef} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value, mediaError: '' }))} placeholder="Post title" maxLength={140} required disabled={saving} /></label>
          <RichTextEditor value={draft.body} onChange={(body) => setDraft((current) => ({ ...current, body, mediaError: '' }))} onError={(message) => setDraft((current) => ({ ...current, mediaError: message }))} disabled={saving} emojiInsertion={emojiInsertion} />
          {error && <p className="blog-feedback error" role="alert">{error}</p>}
          {draft.mediaError && <p className="blog-feedback error" role="alert">{draft.mediaError}</p>}
          {showLinkInput && <div className="blog-link-fields">
            <label className="blog-link-field"><Link2 size={16} /><span className="sr-only">Post link</span><input type="url" value={draft.linkUrl || ''} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://example.com" disabled={saving} /><button type="button" onClick={() => { setDraft((current) => ({ ...current, linkUrl: '', linkTitle: '', linkDescription: '', linkThumbnailUrl: '' })); setShowLinkInput(false) }} aria-label="Remove link"><X size={15} /></button></label>
            <input className="blog-link-metadata" value={draft.linkTitle || ''} onChange={(event) => setDraft((current) => ({ ...current, linkTitle: event.target.value }))} placeholder="Link preview title (optional)" maxLength={200} disabled={saving} />
            <textarea className="blog-link-metadata" value={draft.linkDescription || ''} onChange={(event) => setDraft((current) => ({ ...current, linkDescription: event.target.value }))} placeholder="Link preview description (optional)" maxLength={500} rows={2} disabled={saving} />
            <input className="blog-link-metadata" type="url" value={draft.linkThumbnailUrl || ''} onChange={(event) => setDraft((current) => ({ ...current, linkThumbnailUrl: event.target.value }))} placeholder="Thumbnail URL (optional)" disabled={saving} />
          </div>}
          {showCategoryPicker && <label className="blog-modal-category"><span>Choose a category</span><select value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))} disabled={saving} required>{categories.map(({ name }) => <option key={name} value={name}>{name}</option>)}</select></label>}
          {showEmojiPicker && <div className="blog-emoji-picker" aria-label="Choose an emoji">{['😀', '✨', '💡', '🚀', '❤️', '🎯', '🙌', '📚'].map((emoji) => <button key={emoji} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertEmoji(emoji)} aria-label={`Insert ${emoji}`}>{emoji}</button>)}</div>}
          <MediaUploader onFiles={selectFiles} disabled={saving || optimizing} status={optimizing ? 'Optimizing image(s)…' : ''}>
            {imageItems.length > 0 && <div className="blog-image-previews">
              {imageItems.map((item, index) => <div className="blog-image-preview-item" key={item.id || item.path}>
                {item.file ? <MediaPreview file={item.file} /> : <img src={item.url} alt={`Selected post image ${index + 1}`} />}
                <div className="blog-image-preview-actions">
                  <button type="button" disabled={saving || index === 0} onClick={() => moveImage(index, -1)} aria-label={`Move image ${index + 1} earlier`}><ArrowUp size={14} /></button>
                  <button type="button" disabled={saving || index === imageItems.length - 1} onClick={() => moveImage(index, 1)} aria-label={`Move image ${index + 1} later`}><ArrowDown size={14} /></button>
                  <button type="button" disabled={saving} onClick={() => removeImage(index)} aria-label={`Remove image ${index + 1}`}><X size={14} /></button>
                </div>
              </div>)}
            </div>}
            {videoItem && <div className="blog-video-preview">
              {videoItem.file ? <MediaPreview file={videoItem.file} video /> : <video src={videoItem.url} controls preload="metadata" />}
              <button type="button" disabled={saving} onClick={() => setVideoItem(null)} aria-label="Remove video"><X size={15} /></button>
            </div>}
            {!imageItems.length && !videoItem && <p>Drop images or a video here, or choose files below.</p>}
          </MediaUploader>
          {showPreview && <section className="blog-post-preview"><span>Post preview</span><span className="blog-category-pill">{draft.category || 'Learning'}</span><strong>{draft.title.trim() || 'Your post title'}</strong>
            <SanitizedBlogRichText value={draft.body || '<p>Your post text will appear here.</p>'} className="blog-rich-content" />
            {imageItems.length > 0 && <div className="blog-preview-gallery">{imageItems.map((item, index) => item.file
              ? <div key={item.id}><MediaPreview file={item.file} /></div>
              : <img key={item.id || item.path} src={item.url} alt={`Preview image ${index + 1}`} />)}</div>}
            {videoItem && (videoItem.file ? <MediaPreview file={videoItem.file} video /> : <video src={videoItem.url} controls preload="metadata" />)}
            <BlogPostLinkPreview post={previewPost} />
          </section>}
          <div className="blog-composer-tools">
            <label className="blog-modal-tool"><input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple onChange={chooseFiles} disabled={saving || optimizing || imageItems.length >= 8} /><ImagePlus size={16} /><span>Images ({imageItems.length}/8)</span></label>
            <label className="blog-modal-tool"><input className="sr-only" type="file" accept=".mp4,.webm,video/mp4,video/webm" onChange={chooseFiles} disabled={saving || optimizing || Boolean(videoItem)} /><Video size={16} /><span>Video</span></label>
            <button type="button" className={showLinkInput ? 'active' : ''} onClick={() => setShowLinkInput((shown) => !shown)}><Link2 size={16} /><span>Add link</span></button>
            <button type="button" className={showCategoryPicker ? 'active' : ''} onClick={() => setShowCategoryPicker((shown) => !shown)}><Hash size={16} /><span>Add category</span></button>
            <div className="blog-emoji-wrap"><button type="button" className={showEmojiPicker ? 'active' : ''} onMouseDown={(event) => event.preventDefault()} onClick={() => setShowEmojiPicker((shown) => !shown)}><Smile size={16} /><span>Emoji</span></button></div>
            <button type="button" className={showPreview ? 'active' : ''} onClick={() => setShowPreview((shown) => !shown)}><Eye size={16} /><span>{showPreview ? 'Hide preview' : 'Preview'}</span></button>
          </div>
          {uploadProgress && <div className="blog-upload-progress" role="status">
            <span>Uploading attachments · {uploadProgress.percent}%</span><progress max="100" value={uploadProgress.percent} />
          </div>}
        </div>
        <footer className="blog-modal-footer">
          <button type="button" className="blog-save-draft" onClick={() => onSubmit(false)} disabled={saving}>{saving ? <LoaderCircle size={15} className="spin" /> : <FileText size={15} />} {uploadProgress ? 'Uploading…' : saving ? 'Saving…' : 'Save Draft'}</button>
          <button type="button" className="blog-publish-button" onClick={() => onSubmit(true)} disabled={saving} aria-busy={saving}>{saving ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />} {uploadProgress ? 'Uploading…' : saving ? 'Publishing…' : 'Publish Post'}</button>
        </footer>
      </motion.section>
    </CreatePostModal>
  )
}

function updateCommunityCommentTree(comments, commentId, update) {
  return comments.map((comment) => comment.id === commentId
    ? update(comment)
    : { ...comment, replies: updateCommunityCommentTree(comment.replies || [], commentId, update) })
}

function removeCommunityCommentTree(comments, commentId) {
  return comments.flatMap((comment) => {
    if (comment.id === commentId) return comment.replies || []
    return [{ ...comment, replies: removeCommunityCommentTree(comment.replies || [], commentId) }]
  })
}

function BlogPostComments({ postId, userId, authorName, authorAvatarUrl, onCountChange }) {
  const pageSize = 10
  const [comments, setComments] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [nextOffset, setNextOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [newComment, setNewComment] = useState('')
  const [replyTo, setReplyTo] = useState('')
  const [replyText, setReplyText] = useState('')
  const [editingId, setEditingId] = useState('')
  const [editBody, setEditBody] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listCommunityPostComments(postId, userId)
      .then((result) => {
        if (!active) return
        setComments(result.comments)
        setTotalCount(result.totalCount)
        setNextOffset(result.nextOffset)
        setHasMore(result.hasMore)
        onCountChange(result.totalCount)
      })
      .catch((cause) => { if (active) setError(cause.message || 'Unable to load comments.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [postId, userId, onCountChange])

  const loadMore = async () => {
    setLoadingMore(true)
    setError('')
    try {
      const result = await listCommunityPostComments(postId, userId, { offset: nextOffset, limit: pageSize })
      setComments((current) => [...current, ...result.comments])
      setTotalCount(result.totalCount)
      setNextOffset(result.nextOffset)
      setHasMore(result.hasMore)
      onCountChange(result.totalCount)
    } catch (cause) {
      setError(cause.message || 'Unable to load more comments.')
    } finally {
      setLoadingMore(false)
    }
  }

  const submitComment = async (event, parentId = null) => {
    event.preventDefault()
    const body = parentId ? replyText.trim() : newComment.trim()
    if (!body || !userId || busy) return
    setBusy(true)
    setError('')
    try {
      const comment = await createCommunityPostComment({
        postId,
        parentId,
        body,
        authorName: authorName || 'MagnetHub member',
        authorAvatarUrl,
      }, userId)
      if (parentId) {
        setComments((current) => updateCommunityCommentTree(current, parentId, (parent) => ({
          ...parent,
          replies: [...(parent.replies || []), comment],
        })))
        setReplyText('')
        setReplyTo('')
      } else {
        setComments((current) => [comment, ...current])
        setNextOffset((current) => current + 1)
        setNewComment('')
      }
      setTotalCount((current) => current + 1)
      onCountChange((current) => current + 1)
    } catch (cause) {
      setError(cause.message || 'Unable to add your comment.')
    } finally {
      setBusy(false)
    }
  }

  const saveEdit = async (event, comment) => {
    event.preventDefault()
    if (!editBody.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await updateCommunityPostComment(comment.id, userId, editBody)
      setComments((current) => updateCommunityCommentTree(current, comment.id, (existing) => ({
        ...existing,
        ...updated,
        replies: existing.replies || [],
      })))
      setEditingId('')
      setEditBody('')
    } catch (cause) {
      setError(cause.message || 'Unable to update your comment.')
    } finally {
      setBusy(false)
    }
  }

  const removeComment = async (comment) => {
    if (busy || !window.confirm('Delete this comment? Replies will be kept in the thread.')) return
    setBusy(true)
    setError('')
    try {
      await deleteCommunityPostComment(comment.id, userId)
      setComments((current) => removeCommunityCommentTree(current, comment.id))
      setTotalCount((current) => Math.max(0, current - 1))
      onCountChange((current) => Math.max(0, current - 1))
      try {
        const result = await listCommunityPostComments(postId, userId, { limit: Math.max(pageSize, nextOffset) })
        setComments(result.comments)
        setTotalCount(result.totalCount)
        setNextOffset(result.nextOffset)
        setHasMore(result.hasMore)
        onCountChange(result.totalCount)
      } catch (refreshError) {
        setError(`Comment deleted, but the thread could not be refreshed: ${refreshError.message || 'unknown error'}`)
      }
    } catch (cause) {
      setError(cause.message || 'Unable to delete your comment.')
    } finally {
      setBusy(false)
    }
  }

  const toggleCommentLike = async (comment) => {
    if (busy || !userId) return
    const liked = !comment.liked
    setBusy(true)
    setError('')
    try {
      await setCommunityCommentLiked(comment.id, userId, liked)
      setComments((current) => updateCommunityCommentTree(current, comment.id, (existing) => ({
        ...existing,
        liked,
        likes_count: Math.max(0, (Number(existing.likes_count) || 0) + (liked ? 1 : -1)),
      })))
    } catch (cause) {
      setError(cause.message || 'Unable to update the comment like.')
    } finally {
      setBusy(false)
    }
  }

  const renderComment = (comment, depth = 0) => (
    <CommentItem nested={depth > 0} key={comment.id}>
      <div className="blog-comment-row">
        <BlogAvatar name={comment.author_name || 'Member'} source={comment.author_avatar_url || ''} small />
        <div className="blog-comment-main">
          <div className="blog-comment-bubble">
            <div className="blog-comment-meta">
              <strong>{comment.author_name || 'Community member'}</strong>
              <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
              {comment.updated_at !== comment.created_at && <span>Edited</span>}
            </div>
            {editingId === comment.id
              ? <form className="blog-comment-edit-form" onSubmit={(event) => saveEdit(event, comment)}>
                <textarea value={editBody} onChange={(event) => setEditBody(event.target.value)} maxLength={2000} rows={3} autoFocus aria-label="Edit your comment" />
                <div><button type="button" onClick={() => { setEditingId(''); setEditBody('') }} disabled={busy}>Cancel</button><button type="submit" disabled={busy || !editBody.trim()}>{busy ? 'Saving…' : 'Save'}</button></div>
              </form>
              : <p className="blog-comment-body">{comment.body}</p>}
          </div>
          <div className="blog-comment-actions">
            {userId
              ? <button type="button" className={comment.liked ? 'active' : ''} aria-pressed={comment.liked} onClick={() => toggleCommentLike(comment)} disabled={busy}>{comment.liked ? 'Liked' : 'Like'}{comment.likes_count > 0 ? ` · ${comment.likes_count}` : ''}</button>
              : <Link to="/login">Like{comment.likes_count > 0 ? ` · ${comment.likes_count}` : ''}</Link>}
            {userId
              ? <button type="button" onClick={() => { setReplyTo(replyTo === comment.id ? '' : comment.id); setReplyText('') }} disabled={busy}>Reply</button>
              : <Link to="/login">Reply</Link>}
            {userId === comment.author_id && editingId !== comment.id && <>
              <button type="button" onClick={() => { setEditingId(comment.id); setEditBody(comment.body) }} disabled={busy}>Edit</button>
              <button type="button" onClick={() => removeComment(comment)} disabled={busy}>Delete</button>
            </>}
          </div>
          {replyTo === comment.id && userId && <form className="blog-comment-reply-form" onSubmit={(event) => submitComment(event, comment.id)}>
            <BlogAvatar name={authorName || 'You'} source={authorAvatarUrl || ''} small />
            <label className="sr-only" htmlFor={`reply-${comment.id}`}>Reply to {comment.author_name}</label>
            <input id={`reply-${comment.id}`} value={replyText} onChange={(event) => setReplyText(event.target.value)} placeholder={`Reply to ${comment.author_name || 'comment'}…`} maxLength={2000} autoFocus />
            <button type="submit" disabled={busy || !replyText.trim()} aria-label="Post reply">{busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}</button>
          </form>}
        </div>
      </div>
      {comment.replies?.length > 0 && <div className="blog-comment-replies">{comment.replies.map((reply) => renderComment(reply, depth + 1))}</div>}
    </CommentItem>
  )

  return <CommentSection>
    {userId
      ? <form className="blog-comment-form" onSubmit={(event) => submitComment(event)}>
        <BlogAvatar name={authorName || 'You'} source={authorAvatarUrl || ''} small />
        <label className="sr-only" htmlFor={`new-comment-${postId}`}>Write a comment</label>
        <input id={`new-comment-${postId}`} value={newComment} onChange={(event) => setNewComment(event.target.value)} placeholder="Write a comment…" maxLength={2000} />
        <button type="submit" disabled={busy || !newComment.trim()} aria-label="Post comment">{busy ? <LoaderCircle size={15} className="spin" /> : <Send size={15} />}</button>
      </form>
      : <p className="blog-feed-login-prompt"><Link to="/login">Sign in</Link> to join the conversation.</p>}
    {error && <p className="blog-comment-error" role="alert">{error}</p>}
    {loading
      ? <p className="blog-comments-status"><LoaderCircle size={15} className="spin" /> Loading comments…</p>
      : comments.length
        ? <div className="blog-comment-list">{comments.map((comment) => renderComment(comment))}</div>
        : <p className="blog-comments-empty">No comments yet. Start the conversation.</p>}
    {hasMore && <button type="button" className="blog-comments-more" onClick={loadMore} disabled={loadingMore}>{loadingMore ? <LoaderCircle size={15} className="spin" /> : null}Load more comments</button>}
    {!loading && totalCount > 0 && <span className="sr-only" aria-live="polite">{totalCount} comments total</span>}
  </CommentSection>
}

function BlogFeedCard({ post, userId, userAvatar, commenterName, isAdmin, saved, onSave, onEdit, onDelete }) {
  const [liked, setLiked] = useState(Boolean(post.liked))
  const [likes, setLikes] = useState(Number(post.likes_count) || 0)
  const [shares, setShares] = useState(Number(post.shares_count) || 0)
  const [commentsCount, setCommentsCount] = useState(Number(post.comments_count) || 0)
  const [showComments, setShowComments] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const [shareOpen, setShareOpen] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [likeBusy, setLikeBusy] = useState(false)
  const [likeError, setLikeError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const isOwner = Boolean(userId && post.author_id === userId && post.post_kind === 'community')
  const canManage = isOwner || isAdmin
  const author = isOwner ? 'You' : post.author_name || (post.post_kind === 'community' ? 'Community member' : 'MagnetHub')
  const role = post.post_kind === 'community' ? 'Author' : 'Admin'
  const postedAt = post.published_at || post.created_at
  const bodyText = blogHtmlToText(post.body || post.excerpt || '')
  const canExpand = bodyText.length > 320
  const url = `${window.location.origin}/blog/${encodeURIComponent(post.slug)}`

  const toggleLike = async () => {
    if (!userId || likeBusy) return
    const nextLiked = !liked
    setLikeBusy(true)
    setLikeError('')
    setLiked(nextLiked)
    setLikes((count) => Math.max(0, count + (nextLiked ? 1 : -1)))
    try {
      const changed = await setCommunityPostLiked(post.id, userId, nextLiked)
      if (nextLiked && !changed) setLikes((count) => Math.max(0, count - 1))
    } catch (cause) {
      setLiked(liked)
      setLikes((count) => Math.max(0, count + (liked ? 1 : -1)))
      setLikeError(cause.message || 'Unable to update your like.')
    } finally {
      setLikeBusy(false)
    }
  }

  const recordShare = async () => {
    if (!userId || shareBusy) return
    setShareBusy(true)
    try {
      const recorded = await recordCommunityPostShare(post.id, userId)
      if (recorded) setShares((count) => count + 1)
    } catch (cause) {
      setShareMessage(`Share completed, but its count could not be updated: ${cause.message || 'unknown error'}`)
    } finally {
      setShareBusy(false)
    }
  }

  const copyPostLink = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setShareOpen(false)
      setShareMessage('Post link copied.')
      await recordShare()
    } catch {
      setShareMessage('Could not copy the post link.')
    }
  }

  const shareNative = async () => {
    try {
      await navigator.share({ title: post.title, text: post.excerpt || '', url })
      setShareOpen(false)
      await recordShare()
    } catch (cause) {
      if (cause?.name !== 'AbortError') setShareMessage(cause.message || 'Unable to share this post.')
    }
  }

  const shareText = `${post.title} ${url}`
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`
  const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const shareOptions = <div className="blog-feed-share-options" id={`share-options-${post.id}`} role="group" aria-label="Share this post">
    <button type="button" onClick={copyPostLink} disabled={shareBusy}><Copy size={15} />Copy post link</button>
    {supportsNativeShare && <button type="button" onClick={shareNative} disabled={shareBusy}><Share2 size={15} />Share with device</button>}
    <a href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => { setShareOpen(false); recordShare() }}><span className="blog-share-brand whatsapp">W</span>Share on WhatsApp</a>
    <a href={facebookUrl} target="_blank" rel="noreferrer" onClick={() => { setShareOpen(false); recordShare() }}><span className="blog-share-brand facebook">f</span>Share on Facebook</a>
  </div>

  return (
    <PostCard post={post}>
      <header className="blog-feed-author">
        <BlogAvatar name={author} source={isOwner ? userAvatar : safeExternalUrl(post.author_avatar_url)} />
        <div className="blog-feed-author-copy">
          <strong>{author}</strong>
          <span className="blog-feed-role">{post.post_kind === 'community' ? <BadgeCheck size={12} /> : null}{role}</span>
          <time dateTime={postedAt || undefined}>{postedAt ? new Date(postedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Recently'}</time>
        </div>
        <span className="blog-feed-menu-wrap">
          <PostMenu
            canManage={canManage}
            isAdmin={isAdmin}
            isOwner={isOwner}
            post={post}
            saved={saved}
            userId={userId}
            onEdit={onEdit}
            onDelete={onDelete}
            onSave={onSave}
            onCopy={copyPostLink}
          />
        </span>
      </header>
      <div className="blog-feed-content">
        <div className="blog-feed-tags">
          <span className="blog-category-pill">{post.category || 'Learning'}</span>
          {post.featured && <span className="blog-featured-label">Featured</span>}
        </div>
        <h3><Link to={`/blog/${encodeURIComponent(post.slug)}`}>{post.title}</Link></h3>
        {post.body
          ? <div className={`blog-rich-content blog-feed-body${canExpand && !expanded ? ' collapsed' : ''}`}><SanitizedBlogRichText value={post.body} /></div>
          : post.excerpt && <p>{post.excerpt}</p>}
        {canExpand && <button type="button" className="blog-feed-expand" aria-expanded={expanded} onClick={() => setExpanded((current) => !current)}>{expanded ? 'Show Less' : 'Read More'}</button>}
        <PostGallery post={post} className="blog-feed-gallery" />
        {post.video_path && <video className="blog-feed-video" src={post.video_url || publicCatalogImage(post.video_path)} controls preload="metadata">Your browser does not support embedded video.</video>}
        <BlogPostLinkPreview post={post} />
      </div>
      <div className="blog-feed-engagement" aria-label="Post engagement">
        <span><Heart size={14} />{likes} {likes === 1 ? 'like' : 'likes'}</span>
        <button type="button" onClick={() => setShowComments((current) => !current)}>{commentsCount} {commentsCount === 1 ? 'comment' : 'comments'}</button>
        <span>{shares} {shares === 1 ? 'share' : 'shares'}</span>
      </div>
      <PostActions
        userId={userId}
        liked={liked}
        saved={saved}
        showComments={showComments}
        onLike={toggleLike}
        onToggleComments={() => setShowComments((current) => !current)}
        onToggleShare={() => setShareOpen((current) => !current)}
        onSave={() => onSave(post.id)}
        shareOpen={shareOpen}
        shareOptions={shareOptions}
        shareOptionsId={`share-options-${post.id}`}
        likeDisabled={likeBusy}
      />
      {shareMessage && <p className="blog-feed-feedback" role="status">{shareMessage}</p>}
      {likeError && <p className="blog-feed-feedback error" role="alert">{likeError}</p>}
      {showComments && <BlogPostComments
        postId={post.id}
        userId={userId}
        authorName={commenterName}
        authorAvatarUrl={userAvatar}
        onCountChange={setCommentsCount}
      />}
    </PostCard>
  )
}

function BlogListing() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const userId = profile?.id || user?.uid || user?.id
  const {
    posts,
    setPosts,
    myPosts,
    setMyPosts,
    savedIds,
    setSavedIds,
    categories,
    loading,
    error,
    setError,
    reload: reloadBlogFeed,
  } = useBlogFeed(userId)
  const [section, setSection] = useState('home')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState({ title: '', body: '', category: 'Digital Marketing', linkUrl: '', linkTitle: '', linkDescription: '', linkThumbnailUrl: '' })
  const [imageItems, setImageItems] = useState([])
  const [videoItem, setVideoItem] = useState(null)
  const [editingPostId, setEditingPostId] = useState('')
  const [previousMediaPaths, setPreviousMediaPaths] = useState([])
  const [uploadProgress, setUploadProgress] = useState(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const submissionInFlight = useRef(false)
  const [notice, setNotice] = useState('')
  const [visibleCount, setVisibleCount] = useState(8)

  useEffect(() => {
    if (!notice) return undefined
    const timeout = window.setTimeout(() => setNotice(''), 4500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  useEffect(() => { setVisibleCount(8) }, [section, query])

  useEffect(() => {
    if (searchParams.get('compose') === '1' && user) {
      setComposerOpen(true)
      setSearchParams((current) => {
        current.delete('compose')
        return current
      }, { replace: true })
    }
  }, [searchParams, setSearchParams, user])

  const publicPosts = useMemo(() => posts
    .filter((post) => post.published)
    .sort((left, right) => new Date(right.published_at || right.created_at) - new Date(left.published_at || left.created_at)), [posts])
  const filteredPosts = useMemo(() => {
    const search = query.trim().toLocaleLowerCase()
    let selectedPosts = publicPosts
    if (section === 'mine') selectedPosts = myPosts
    else if (section === 'drafts') selectedPosts = myPosts.filter((post) => !post.published)
    else if (section === 'saved') selectedPosts = publicPosts.filter((post) => savedIds.includes(post.id))
    else if (section.startsWith('category:')) selectedPosts = publicPosts.filter((post) => post.category === section.slice(9))
    return selectedPosts.filter((post) => !search || [post.title, post.excerpt, post.body, post.category, post.author_name]
      .some((value) => value?.toLocaleLowerCase().includes(search)))
  }, [publicPosts, myPosts, savedIds, section, query])
  const featuredPosts = section === 'home' || section === 'published'
    ? publicPosts.filter((post) => post.featured).slice(0, 2)
    : []
  const categoryCounts = useMemo(() => {
    const counts = publicPosts.reduce((result, post) => {
      const category = post.category || 'Learning'
      result[category] = (result[category] || 0) + 1
      return result
    }, {})
    return counts
  }, [publicPosts])
  const trending = Object.entries(categoryCounts).sort((left, right) => right[1] - left[1]).slice(0, 4)
  const popularCategories = useMemo(() => {
    return categories.map(({ name }) => [name, categoryCounts[name] || 0])
      .sort((left, right) => right[1] - left[1])
      .slice(0, 5)
  }, [categories, categoryCounts])
  const contributors = useMemo(() => [...new Set(publicPosts
    .filter((post) => post.post_kind === 'community' && post.author_name)
    .map((post) => post.author_name))].slice(0, 3), [publicPosts])
  const heading = section === 'mine' ? 'My posts'
    : section === 'published' ? 'Published posts'
      : section === 'drafts' ? 'My drafts'
        : section === 'saved' ? 'Saved posts'
          : section.startsWith('category:') ? section.slice(9)
            : 'Latest posts'
  const canPost = Boolean(user && profile?.account_status === 'active')
  const isAdmin = Boolean(profile?.role === 'admin' && profile?.account_status === 'active')
  const authorName = profile?.display_name || user?.user_metadata?.display_name || 'MagnetHub member'
  const authorAvatar = safeExternalUrl(user?.user_metadata?.avatar_url || user?.user_metadata?.picture || '')

  const refreshBlog = reloadBlogFeed

  const submitPost = async (published) => {
    if (submissionInFlight.current) return
    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: '/blog', search: '?compose=1', hash: '' },
        },
      })
      return
    }
    if (!canPost) {
      setError('Your account must be active to create a post.')
      return
    }
    if (draft.mediaError) {
      return
    }
    const bodyText = blogHtmlToText(draft.body)
    if (!draft.title.trim() || !bodyText || bodyText.length > 10000 || !draft.category) {
      setError('Add a title, write up to 10,000 characters, and choose a topic before saving.')
      return
    }

    submissionInFlight.current = true
    setSaving(true)
    setUploadProgress(null)
    setError('')
    setNotice('')
    try {
      const postPayload = {
        ...draft,
        title: draft.title.trim(),
        body: draft.body,
        content: draft.body,
        category: draft.category,
        post_kind: 'community',
        published,
        publishedAt: published ? new Date().toISOString() : draft.publishedAt,
        imagePaths: imageItems.map((item) => item.path).filter(Boolean),
        videoPath: videoItem?.path || '',
        mediaFiles: [
          ...imageItems.filter((item) => item.file).map((item) => ({ file: item.file, type: 'image' })),
          ...(videoItem?.file ? [{ file: videoItem.file, type: 'video' }] : []),
        ],
        previousMediaPaths,
        onProgress: setUploadProgress,
      }
      const postUser = { id: userId, displayName: authorName, avatarUrl: authorAvatar }
      const savedPost = editingPostId
        ? await saveCommunityPost({ ...postPayload, id: editingPostId }, postUser)
        : await createPost(postPayload, postUser)
      let updatedPost = savedPost
      let mediaUrlError = ''
      try {
        [updatedPost] = await withCommunityMediaUrls([savedPost])
      } catch (cause) {
        mediaUrlError = cause.message || 'Unable to load the post attachments.'
      }
      setPosts((current) => [updatedPost, ...current.filter((post) => post.id !== updatedPost.id)])
      setMyPosts((current) => [updatedPost, ...current.filter((post) => post.id !== updatedPost.id)])
      setDraft({ title: '', body: '', category: categories[0]?.name || 'Digital Marketing', linkUrl: '', linkTitle: '', linkDescription: '', linkThumbnailUrl: '' })
      setImageItems([])
      setVideoItem(null)
      setEditingPostId('')
      setPreviousMediaPaths([])
      setComposerOpen(false)
      setNotice(published ? 'Your post is now published.' : 'Your draft has been saved.')
      setSection(published ? 'home' : 'drafts')
      if (published) setQuery('')
      const warnings = [
        savedPost.cleanupError && `its previous attachment could not be removed: ${savedPost.cleanupError}`,
        mediaUrlError && `its attachments could not be loaded: ${mediaUrlError}`,
      ].filter(Boolean)
      if (warnings.length) setError(`Your post was saved, but ${warnings.join('; and ')}.`)
    } catch (cause) {
      setError(cause.message || 'Unable to save your post.')
    } finally {
      submissionInFlight.current = false
      setSaving(false)
      setUploadProgress(null)
    }
  }

  const handleSave = async (postId) => {
    if (!userId) return
    const shouldSave = !savedIds.includes(postId)
    setError('')
    try {
      await setBlogPostSaved(postId, userId, shouldSave)
      setSavedIds((current) => shouldSave ? [...current, postId] : current.filter((id) => id !== postId))
    } catch (cause) {
      setError(cause.message || 'Unable to update saved posts.')
    }
  }

  const editPost = (post, useAdminPanel = false) => {
    if (useAdminPanel) {
      navigate('/admin/dashboard?tab=blog')
      return
    }
    const existingImagePaths = Array.isArray(post.image_paths) && post.image_paths.length
      ? post.image_paths
      : [post.featured_image_path].filter(Boolean)
    const imageUrls = Array.isArray(post.image_urls) ? post.image_urls : []
    const existingMediaPaths = [...existingImagePaths, post.video_path].filter(Boolean)
    setError('')
    setDraft({
      title: post.title,
      body: post.body || '',
      category: post.category || categories[0]?.name || 'Digital Marketing',
      publishedAt: post.published_at,
      linkUrl: post.link_url || '',
      linkTitle: post.link_title || '',
      linkDescription: post.link_description || '',
      linkThumbnailUrl: post.link_thumbnail_url || '',
    })
    setImageItems(existingImagePaths.map((path, index) => ({
      id: `${post.id}-${index}`,
      path,
      url: imageUrls[index] || post.featured_image_url || '',
    })))
    setVideoItem(post.video_path ? {
      id: `${post.id}-video`,
      path: post.video_path,
      url: post.video_url || '',
    } : null)
    setPreviousMediaPaths(existingMediaPaths)
    setEditingPostId(post.id)
    setSection('mine')
    setComposerOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const removePost = async (post, useAdminPanel = false) => {
    if (!userId || !window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return
    setError('')
    try {
      if (useAdminPanel) await deleteBlogPost(post.id)
      else await deleteCommunityPost(post.id, userId)
      await refreshBlog()
      setNotice('Post deleted.')
    } catch (cause) {
      setError(cause.message || 'Unable to delete your post.')
      if (cause.message?.startsWith('Post deleted,')) {
        try {
          await refreshBlog()
        } catch (refreshError) {
          setError(`${cause.message} Feed refresh failed: ${refreshError.message || 'unknown error'}`)
        }
      }
    }
  }

  const chooseSection = (nextSection) => {
    setSection(nextSection)
    setNotice('')
  }
  const openComposer = () => {
    if (!user) {
      navigate('/login', {
        state: {
          from: { pathname: '/blog', search: '?compose=1', hash: '' },
        },
      })
      return
    }
    setError('')
    setComposerOpen(true)
  }

  return (
    <main className="blog-social-page">
      <PageMetadata title="MagnetHub Blog | Learn, Build, Share" description="Explore practical guides and share what you are learning with the MagnetHub community." path="/blog" />
      <BlogLayout hero={<header className="blog-social-hero">
        <div className="blog-social-hero-inner">
          <span className="blog-hero-mark"><Zap size={19} fill="currentColor" /></span>
          <div><span className="blog-hero-kicker">MagnetHub community</span><h1>Ideas grow when we share.</h1><p>Learn together, share what works, and take your next step.</p></div>
          <label className="blog-social-search"><Search size={17} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search posts and topics" aria-label="Search posts and topics" /></label>
        </div>
      </header>}>
      <div className="blog-social-layout">
        <BlogSidebar side="left" label="Blog navigation">
          <Link to="/" className="blog-brand"><span className="blog-brand-mark"><Zap size={18} fill="currentColor" /></span><span>Magnet<span>Hub</span></span></Link>
          <nav className="blog-social-nav">
            <button type="button" className={section === 'home' ? 'active' : ''} onClick={() => chooseSection('home')}><BookOpen size={17} /><span>Blog Home</span></button>
            <button type="button" className={section === 'published' ? 'active' : ''} onClick={() => chooseSection('published')}><FileText size={17} /><span>Published Posts</span></button>
            {user && <>
              <button type="button" className={section === 'mine' ? 'active' : ''} onClick={() => chooseSection('mine')}><UserRound size={17} /><span>My Posts</span><small>{myPosts.filter((post) => post.published).length}</small></button>
              <button type="button" className={section === 'drafts' ? 'active' : ''} onClick={() => chooseSection('drafts')}><Pencil size={17} /><span>Drafts</span><small>{myPosts.filter((post) => !post.published).length}</small></button>
              <button type="button" className={section === 'saved' ? 'active' : ''} onClick={() => chooseSection('saved')}><Bookmark size={17} /><span>Saved Posts</span></button>
            </>}
            {profile?.role === 'admin' && profile?.account_status === 'active' && <Link to="/admin/dashboard?tab=blog"><Settings size={17} /><span>Manage Posts</span></Link>}
          </nav>
          <CategoryFilter categories={categories} activeCategory={section.startsWith('category:') ? section.slice(9) : ''} onSelect={(name) => chooseSection(`category:${name}`)} />
          <div className="blog-sidebar-foot"><span>Thoughtful ideas. Real progress.</span><Link to="/about">About MagnetHub <ArrowRight size={13} /></Link></div>
        </BlogSidebar>

        <section className="blog-social-center" aria-label="Community posts">
          {!isSupabaseConfigured && <p className="blog-system-notice">{supabaseConfigurationError}</p>}
          {error && !composerOpen && <p className="blog-feedback error" role="alert">{error}</p>}
          {user
            ? <CreatePostComposer authorName={authorName} authorAvatar={authorAvatar} disabled={!canPost} onOpen={openComposer} previewText={draft.body} />
            : <div className="blog-join-card"><div className="blog-join-icon"><UsersRound size={21} /></div><div><strong>Have something to share?</strong><p>Sign in to publish a post, save ideas, and keep your drafts.</p></div><Link to="/login" state={{ from: { pathname: '/blog', search: '?compose=1', hash: '' } }} className="blog-publish-button">Sign in <ArrowRight size={15} /></Link></div>}

          {featuredPosts.length > 0 && <section className="blog-featured-strip">
            <div className="blog-feed-section-heading"><div><span>Handpicked for you</span><h2>Featured posts</h2></div><Sparkles size={18} /></div>
            <div className="blog-featured-posts">{featuredPosts.map((post) => <Link key={post.id} to={`/blog/${encodeURIComponent(post.slug)}`} className="blog-featured-post"><span className="blog-category-pill">{post.category || 'Learning'}</span><strong>{post.title}</strong><span>{post.excerpt || 'Explore this featured MagnetHub article.'}</span></Link>)}</div>
          </section>}

          <div className="blog-feed-toolbar"><div><span className="blog-feed-kicker">{section === 'home' ? 'Your community feed' : 'Explore MagnetHub'}</span><h2>{heading}</h2></div><span>{filteredPosts.length} {filteredPosts.length === 1 ? 'post' : 'posts'}</span></div>
          <PostFeed
            posts={filteredPosts}
            loading={loading}
            configured={isSupabaseConfigured}
            renderPost={(post) => <BlogFeedCard key={post.id} post={post} userId={userId} userAvatar={authorAvatar} commenterName={authorName} isAdmin={isAdmin} saved={savedIds.includes(post.id)} onSave={handleSave} onEdit={editPost} onDelete={removePost} />}
            emptyTitle={section === 'drafts' ? 'No drafts yet' : section === 'saved' ? 'Nothing saved yet' : 'No posts here yet'}
            emptyDescription={section === 'drafts' ? 'Save a work in progress from the composer and it will be waiting here.' : section === 'saved' ? 'Save posts you want to come back to later.' : 'Be the first to share an idea with the MagnetHub community.'}
            visibleCount={visibleCount}
            onLoadMore={() => setVisibleCount((count) => count + 8)}
          />
        </section>

        <BlogSidebar side="right" label="Community highlights">
          <section className="blog-sidebar-panel">
            <div className="blog-panel-heading"><h2><Flame size={16} /> Trending topics</h2></div>
            {trending.length ? trending.map(([category, count]) => <button type="button" className="blog-trend-row" key={category} onClick={() => chooseSection(`category:${category}`)}><span><Hash size={14} />{category}</span><small>{count} {count === 1 ? 'post' : 'posts'}</small></button>)
              : <p className="blog-panel-empty">Topics will appear as the community shares.</p>}
          </section>
          <section className="blog-sidebar-panel">
            <div className="blog-panel-heading"><h2><Hash size={16} /> Popular categories</h2></div>
            {popularCategories.map(([category, count]) => <button type="button" className="blog-trend-row" key={category} onClick={() => chooseSection(`category:${category}`)}><span>{category}</span><small>{count} posts</small></button>)}
          </section>
          <section className="blog-sidebar-panel">
            <div className="blog-panel-heading"><h2><Star size={16} /> Featured articles</h2></div>
            {publicPosts.filter((post) => post.featured).slice(0, 3).map((post) => <Link key={post.id} to={`/blog/${encodeURIComponent(post.slug)}`} className="blog-sidebar-article"><span>{post.category || 'Learning'}</span><strong>{post.title}</strong></Link>)}
            {!publicPosts.some((post) => post.featured) && <p className="blog-panel-empty">Editor picks are coming soon.</p>}
          </section>
          <section className="blog-sidebar-panel">
            <div className="blog-panel-heading"><h2><Users size={16} /> Recent contributors</h2></div>
            {contributors.length ? contributors.map((name) => <div className="blog-contributor" key={name}><span className="blog-avatar small">{name.slice(0, 1).toLocaleUpperCase()}</span><strong>{name}</strong><span>Contributor</span></div>)
              : <p className="blog-panel-empty">Your voice could be the first.</p>}
          </section>
          <section className="blog-community-card"><span className="blog-community-icon"><UsersRound size={18} /></span><strong>A community built to help you grow</strong><p>Share practical lessons, ask thoughtful questions, and help others move forward.</p><Link to="/about">About MagnetHub <ArrowRight size={14} /></Link></section>
        </BlogSidebar>
      </div>
      </BlogLayout>
      <AnimatePresence>
        {notice && <motion.div
          key={notice}
          className="blog-toast"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18 }}
        >
          <Check size={17} />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={16} /></button>
        </motion.div>}
      </AnimatePresence>
      <AnimatePresence>
        {composerOpen && <BlogComposerModal
          authorName={authorName}
          authorAvatar={authorAvatar}
          categories={categories}
          draft={draft}
          setDraft={setDraft}
          imageItems={imageItems}
          setImageItems={setImageItems}
          videoItem={videoItem}
          setVideoItem={setVideoItem}
          uploadProgress={uploadProgress}
          saving={saving}
          editing={Boolean(editingPostId)}
          error={error}
          onClose={() => setComposerOpen(false)}
          onSubmit={submitPost}
        />}
      </AnimatePresence>
    </main>
  )
}

function Catalog() {
  const [query, setQuery] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const { courses, loading, error } = useCourseList()
  const topic = searchParams.get('topic') || 'All'
  const filtered = courses.filter((course) => {
    const matchesTopic = topic === 'All' || course.topic === topic
    const searchable = `${course.title} ${course.subtitle} ${course.topic}`.toLowerCase()
    return matchesTopic && searchable.includes(query.toLowerCase())
  })

  const chooseTopic = (nextTopic) => {
    const next = new URLSearchParams(searchParams)
    if (nextTopic === 'All') next.delete('topic')
    else next.set('topic', nextTopic)
    setSearchParams(next, { replace: true })
  }

  return (
    <main className="page-shell catalog-page">
      <PageMetadata title="Course Catalog | MagnetHub" description="Browse MagnetHub’s practical courses and find the right next step for your skills." path="/catalog" />
      <div className="container">
        <PreviewNotice />
        <div className="page-heading"><span className="eyebrow dark">Explore the catalog</span><h1>Find your next skill</h1><p>Practical learning for building an independent, digital-first career.</p></div>
        <div className="catalog-tools">
          <label className="search-box"><Search size={18} /><input aria-label="Search courses" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search courses" /></label>
          <div className="topic-filters" id="topics"><AnimatedButton className={topic === 'All' ? 'active' : ''} onClick={() => chooseTopic('All')}>All</AnimatedButton>{TOPICS.map((t) => <AnimatedButton key={t} className={topic === t ? 'active' : ''} onClick={() => chooseTopic(t)}>{t}</AnimatedButton>)}</div>
        </div>
        {error && <div className="inline-error" role="alert">Unable to load courses: {error}</div>}
        {loading ? <p className="loading-state"><LoaderCircle className="spin" /> Loading courses…</p>
          : filtered.length ? <div className="course-grid">{filtered.map((course) => <CourseCard course={course} key={course.id} />)}</div>
            : <div className="empty-state"><Search /><h3>No courses found</h3><p>Try a different search or topic.</p></div>}
      </div>
    </main>
  )
}

function CourseDetail({ siteSettings, siteSettingsError }) {
  return <CourseDetailsPage siteSettings={siteSettings} siteSettingsError={siteSettingsError} />
}

const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

const signUpSchema = signInSchema.extend({
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  fullName: z.string().trim().min(2, 'Enter your name.'),
  confirmPassword: z.string().min(8, 'Confirm your password.'),
}).refine((values) => values.password === values.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.',
})

const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  confirmPassword: z.string().min(8, 'Confirm your password.'),
}).refine((values) => values.password === values.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.',
})

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
})

const authSchemas = {
  login: signInSchema,
  register: signUpSchema,
  'forgot-password': forgotPasswordSchema,
  'reset-password': resetPasswordSchema,
}

function getAuthErrorMessage(error) {
  const code = error?.code || error?.name || ''
  const message = error?.message || ''
  const normalizedMessage = message.toLowerCase()

  if (code === 'invalid_credentials' || normalizedMessage.includes('invalid login credentials')) {
    return 'Email or password is incorrect. Check your details and try again.'
  }
  if (code === 'email_not_confirmed' || normalizedMessage.includes('email not confirmed')) {
    return 'Please confirm your email address using the link we sent before signing in.'
  }
  if (code === 'user_already_exists' || normalizedMessage.includes('already registered')) {
    return 'An account already exists for this email. Sign in or reset your password.'
  }
  if (code === 'weak_password' || normalizedMessage.includes('password should be')) {
    return 'Choose a stronger password with at least 8 characters.'
  }
  if (error instanceof TypeError || normalizedMessage.includes('failed to fetch') || normalizedMessage.includes('network')) {
    return 'Unable to reach Supabase. Check your internet connection and try again.'
  }
  if (message) return message
  return 'Authentication request failed. Please try again.'
}

function AuthPage({ mode }) {
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('status')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [successPopupOpen, setSuccessPopupOpen] = useState(false)
  const submissionLock = useRef(false)
  const navigate = useNavigate()
  const location = useLocation()
  const { isConfigured, configurationError, signUp, signIn, resetPassword, updatePassword } = useAuth()
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(authSchemas[mode]),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  })

  const submit = async (values) => {
    if (submissionLock.current) return

    submissionLock.current = true
    setSubmitting(true)
    setMessage('')
    try {
      if (mode === 'forgot-password') {
        await resetPassword(values.email)
        setMessageType('status')
        setMessage('If an account exists for that email, a password reset link has been sent.')
        return
      }

      if (mode === 'reset-password') {
        await updatePassword(values.password)
        setMessageType('status')
        setMessage('Your password has been updated. You can now sign in with it.')
        return
      }

      if (mode === 'register') {
        const data = await signUp(values)
        if (!data.session) {
          setMessageType('status')
          setMessage('Check your email to confirm your account, then sign in.')
          return
        }
        setSuccessPopupOpen(true)
        return
      }

      const { user: signedInUser } = await signIn(values)
      const { data: signedInProfile, error: profileError } = await requireSupabase().from('profiles')
        .select('role')
        .eq('id', signedInUser.id)
        .single()
      if (profileError) throw profileError
      const returnTo = location.state?.from
      const defaultDashboard = signedInProfile.role === 'admin' ? '/admin/dashboard' : '/student/dashboard'
      const returnPath = returnTo
        ? `${returnTo.pathname}${returnTo.search || ''}${returnTo.hash || ''}`
        : ''
      const isAdminDestination = returnTo?.pathname?.startsWith('/admin')
      const hasMatchingRole = signedInProfile.role === 'admin' ? isAdminDestination : !isAdminDestination
      navigate(returnPath && hasMatchingRole ? returnPath : defaultDashboard, {
        replace: true,
        state: { authNotice: 'Signed in successfully.' },
      })
    } catch (cause) {
      setMessageType('alert')
      setMessage(getAuthErrorMessage(cause))
    } finally {
      submissionLock.current = false
      setSubmitting(false)
    }
  }

  const pageCopy = {
    login: { eyebrow: 'Welcome back', title: 'Sign in to MagnetHub', action: 'Sign in' },
    register: { eyebrow: 'Start learning', title: 'Create your account', action: 'Create account' },
    'forgot-password': { eyebrow: 'Account recovery', title: 'Reset your password', action: 'Send reset link' },
    'reset-password': { eyebrow: 'Choose a new password', title: 'Set a new password', action: 'Update password' },
  }[mode]
  const pageDescription = {
    login: 'Sign in to your MagnetHub account to access your courses and learning dashboard.',
    register: 'Create a MagnetHub account to enroll in courses and track your learning.',
    'forgot-password': 'Request a password reset for your MagnetHub account.',
    'reset-password': 'Set a new password for your MagnetHub account.',
  }[mode]

  return (
    <main className="auth-page"><PageMetadata title={`${pageCopy.title} | MagnetHub`} description={pageDescription} path={location.pathname} /><div className="auth-panel">
      <Logo /><span className="eyebrow dark">{pageCopy.eyebrow}</span>
      <h1>{pageCopy.title}</h1>
      <form onSubmit={handleSubmit(submit)} noValidate>
        {mode === 'register' && <label>Full name<input type="text" autoComplete="name" placeholder="Your name" aria-invalid={Boolean(errors.fullName)} {...register('fullName')} />{errors.fullName && <small className="field-error">{errors.fullName.message}</small>}</label>}
        {(mode === 'login' || mode === 'register' || mode === 'forgot-password') && <label>Email address<input type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} {...register('email')} />{errors.email && <small className="field-error">{errors.email.message}</small>}</label>}
        {(mode === 'login' || mode === 'register' || mode === 'reset-password') && <>
          <label>Password<span className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" aria-invalid={Boolean(errors.password)} {...register('password')} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>{errors.password && <small className="field-error">{errors.password.message}</small>}</label>
          {(mode === 'register' || mode === 'reset-password') && <label>Confirm password<span className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter your password" aria-invalid={Boolean(errors.confirmPassword)} {...register('confirmPassword')} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>{errors.confirmPassword && <small className="field-error">{errors.confirmPassword.message}</small>}</label>}
        </>}
        <AnimatedButton className="btn btn-primary btn-lg" type="submit" disabled={submitting}>{submitting ? 'Please wait…' : pageCopy.action} <ArrowRight size={17} /></AnimatedButton>
      </form>
      {message && <p className="form-message" role={messageType}>{message}</p>}
      {mode === 'login' && <p className="auth-helper-links"><Link to="/forgot-password">Forgot password?</Link></p>}
      {mode === 'register' && <p className="auth-helper-links">Already have an account? <Link to="/login" state={location.state}>Sign in</Link></p>}
      {mode === 'login' && <p className="auth-helper-links">New to MagnetHub? <Link to="/register" state={location.state}>Create account</Link></p>}
      {mode === 'forgot-password' && <p className="auth-helper-links"><Link to="/login">Back to sign in</Link></p>}
      {mode === 'reset-password' && <p className="auth-helper-links">Open the password reset link from your email to continue. If it has expired, <Link to="/forgot-password">request a new one</Link>.</p>}
      {!isConfigured && <small role="alert">{configurationError}</small>}
      {successPopupOpen && <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="account-created-title">
        <div className="modal-box">
          <h2 id="account-created-title">Account created successfully</h2>
          <p>Your MagnetHub account is ready to use.</p>
          <div className="modal-action">
            <button type="button" className="btn btn-primary" onClick={() => {
              setSuccessPopupOpen(false)
              navigate('/student/dashboard', { replace: true })
            }}>Continue</button>
          </div>
        </div>
        <div className="modal-backdrop" />
      </div>}
    </div></main>
  )
}

function Dashboard() {
  const { user, profile } = useAuth()
  const shouldReduceMotion = useReducedMotion()
  const [courses, setCourses] = useState([])
  const [applications, setApplications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshRevision, setRefreshRevision] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      getLearnerCourses(user.id),
      getLearnerEnrollmentApplications(user.id),
    ])
      .then(([courseData, applicationData]) => {
        if (!active) return
        setCourses(courseData)
        setApplications(applicationData)
      })
      .catch((cause) => { if (active) setError(cause.message || 'Unable to load your student dashboard.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user.id, refreshRevision])

  const completedLessons = courses.reduce((total, course) => total + course.completedLessons, 0)
  const overallProgress = courses.length
    ? Math.round(courses.reduce((total, course) => total + course.progress, 0) / courses.length)
    : 0
  const pendingApplications = applications.filter((application) => application.status === 'pending')
  const displayName = profile?.display_name || user.user_metadata?.display_name || user.email
  const formattedDate = (value) => new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })

  return (
    <main className="page-shell student-dashboard-page">
      <div className="container">
        <motion.section
          className="student-welcome"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.38 }}
        >
          <div>
            <span className="eyebrow dark">Student dashboard</span>
            <h1>Welcome back, {displayName}</h1>
            <p>Your courses, payment updates, and learning resources in one place.</p>
          </div>
          <div className="student-welcome-actions">
            <AnimatedButton type="button" className="student-refresh-button" disabled={loading} onClick={() => setRefreshRevision((value) => value + 1)}><RefreshCw size={14} /> Refresh status</AnimatedButton>
            <AnimatedLink to="/catalog" className="btn btn-primary">Explore courses <ArrowRight size={16} /></AnimatedLink>
          </div>
        </motion.section>

        <motion.div
          className="student-stats"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.42, delay: shouldReduceMotion ? 0 : 0.08 }}
        >
          <article><span><BookOpen /></span><div><small>Approved courses</small><strong>{courses.length}</strong></div></article>
          <article><span><WalletCards /></span><div><small>Pending enrollments</small><strong>{pendingApplications.length}</strong></div></article>
          <article><span><TrendingUp /></span><div><small>Overall progress</small><strong>{overallProgress}%</strong></div></article>
          <article><span><Check /></span><div><small>Lessons completed</small><strong>{completedLessons}</strong></div></article>
        </motion.div>

        {error && <div className="inline-error" role="alert">Unable to load dashboard data: {error}</div>}
        {loading ? <p className="loading-state"><LoaderCircle className="spin" /> Loading your student dashboard…</p> : (
          <motion.div
            className="student-dashboard-grid"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.42 }}
          >
            <div className="student-dashboard-main">
              <section className="student-panel">
                <div className="student-panel-heading">
                  <div><span className="eyebrow dark">Your learning</span><h2>Approved courses</h2></div>
                  <span className="student-count">{courses.length} courses</span>
                </div>
                {courses.length
                  ? <div className="learning-list">{courses.map((course) => (
                    <Link to={`/learn/${course.id}`} className="learning-row" key={course.id}>
                      <div className={`learning-thumb ${course.accent}`}><GraduationCap /></div>
                      <div><small>{course.topic}</small><h3>{course.title}</h3><div className="progress"><span style={{ width: `${course.progress}%` }} /></div></div>
                      <span>{course.progress}%</span><ChevronRight />
                    </Link>
                  ))}
                  </div>
                  : <div className="student-empty"><BookOpen /><h3>Your learning starts here</h3><p>Only courses approved for your account appear here.</p><Link className="btn btn-primary" to="/catalog">Explore courses</Link></div>}
              </section>

              <section className="student-panel">
                <div className="student-panel-heading">
                  <div><span className="eyebrow dark">Payment review</span><h2>Pending enrollments</h2></div>
                  <span className="student-count">{pendingApplications.length} pending</span>
                </div>
                {pendingApplications.length
                  ? <div className="student-application-list">{pendingApplications.map((application) => (
                    <article className="student-application-card" key={application.id}>
                      <div className="student-application-icon"><WalletCards size={18} /></div>
                      <div className="student-application-copy">
                        <strong>{application.course_title}</strong>
                        <span>{application.payment_method} · Submitted {formattedDate(application.created_at)}</span>
                        <small>Reference: {application.enrollment_reference}</small>
                      </div>
                      <span className="student-status pending">Payment pending</span>
                    </article>
                  ))}</div>
                  : <p className="student-muted-copy">No payment reviews are pending. New enrollment submissions will appear here.</p>}
              </section>

              <section className="student-panel">
                <div className="student-panel-heading">
                  <div><span className="eyebrow dark">Payment history</span><h2>Enrollment status</h2></div>
                </div>
                {applications.length
                  ? <div className="student-status-list">{applications.map((application) => (
                    <article key={application.id}>
                      <div><strong>{application.course_title}</strong><small>{application.enrollment_reference} · {formattedDate(application.created_at)}</small></div>
                      <span className={`student-status ${application.status}`}>{application.status}</span>
                    </article>
                  ))}</div>
                  : <p className="student-muted-copy">Your payment and enrollment updates will be listed here.</p>}
              </section>
            </div>

            <aside className="student-dashboard-sidebar">
              <section className="student-panel student-profile-panel">
                <div className="student-panel-heading">
                  <div><span className="eyebrow dark">Account</span><h2>Profile information</h2></div>
                  <span className="student-avatar"><UserRound size={20} /></span>
                </div>
                <dl>
                  <div><dt>Full name</dt><dd>{profile?.display_name || user.user_metadata?.display_name || 'Not set'}</dd></div>
                  <div><dt>Email address</dt><dd>{user.email}</dd></div>
                  <div><dt>Account status</dt><dd className="student-account-active">Active</dd></div>
                  <div><dt>Member since</dt><dd>{formattedDate(user.created_at)}</dd></div>
                </dl>
                <Link className="student-settings-link" to="/reset-password"><Settings size={15} /> Account settings <ArrowRight size={14} /></Link>
              </section>

              <section className="student-panel">
                <div className="student-panel-heading"><div><span className="eyebrow dark">Stay updated</span><h2>Notifications</h2></div><Bell size={18} /></div>
                <div className="student-notification">
                  <span className="student-notification-dot" />
                  <p>{pendingApplications.length
                    ? `${pendingApplications.length} payment ${pendingApplications.length === 1 ? 'submission is' : 'submissions are'} awaiting admin review.`
                    : 'You’re all caught up. New course and payment updates will appear here.'}</p>
                </div>
                {applications.some((application) => application.status === 'rejected') && (
                  <div className="student-notification rejected">
                    <span className="student-notification-dot" />
                    <p>A payment submission needs attention. Contact support with your enrollment reference.</p>
                  </div>
                )}
              </section>

              <section className="student-panel">
                <div className="student-panel-heading"><div><span className="eyebrow dark">We’re here to help</span><h2>Support & resources</h2></div><CircleHelp size={18} /></div>
                <div className="student-resource-links">
                  {courses.length
                    ? courses.slice(0, 3).map((course) => <Link key={course.id} to={`/learn/${course.id}`}><BookOpen size={15} /><span>{course.title}</span><ArrowRight size={14} /></Link>)
                    : <p>Learning resources unlock after admin approval.</p>}
                  <Link to="/#contact"><CircleHelp size={15} /><span>Contact MagnetHub support</span><ArrowRight size={14} /></Link>
                </div>
              </section>
            </aside>
          </motion.div>
        )}
      </div>
    </main>
  )
}

const courseSchema = z.object({
  title: z.string().trim().min(3, 'Enter a course title.'),
  topic: z.enum(TOPICS),
  summary: z.string().trim().min(10, 'Add a short course summary.'),
  description: z.string().optional(),
  learningOutcomes: z.string().optional(),
  price: z.coerce.number().min(0.01, 'Price must be at least $0.01.'),
  discountedPrice: z.preprocess((value) => value === '' || value == null ? undefined : Number(value), z.number().positive().optional()),
  format: z.string().optional(),
  instructorName: z.string().optional(),
  instructorBio: z.string().optional(),
  instructorPhotoUrl: z.string().trim().url('Enter a valid instructor photo URL.').or(z.literal('')).optional(),
  instructorSkills: z.string().optional(),
  requirements: z.string().optional(),
  targetAudience: z.string().optional(),
  published: z.boolean(),
  featured: z.boolean(),
}).superRefine((values, context) => {
  if (values.discountedPrice && values.discountedPrice >= values.price) {
    context.addIssue({ code: 'custom', path: ['discountedPrice'], message: 'Discounted price must be lower than the regular price.' })
  }
})

const lessonSchema = z.object({
  title: z.string().trim().min(2, 'Enter a lesson title.'),
  content: z.string().trim().optional(),
  sortOrder: z.coerce.number().int().min(0),
  published: z.boolean(),
})

const moduleSchema = z.object({
  title: z.string().trim().min(2, 'Enter a module title.'),
  description: z.string().optional(),
  lessonTitles: z.string().optional(),
  sortOrder: z.coerce.number().int().min(0),
})

const emptyCourseForm = {
  title: '',
  topic: TOPICS[0],
  summary: '',
  description: '',
  learningOutcomes: '',
  price: 0,
  discountedPrice: '',
  format: '',
  instructorName: '',
  instructorBio: '',
  instructorPhotoUrl: '',
  instructorSkills: '',
  imagePath: '',
  requirements: '',
  targetAudience: '',
  published: false,
  featured: false,
}

const emptyModuleForm = { title: '', description: '', lessonTitles: '', sortOrder: 0 }

function Admin() {
  const { user } = useAuth()
  const { courses, loading: coursesLoading, error: coursesError, refresh } = useCourseList(true)
  const [roleLoading, setRoleLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminError, setAdminError] = useState('')
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [editingCourseId, setEditingCourseId] = useState('')
  const [modules, setModules] = useState([])
  const [modulesLoading, setModulesLoading] = useState(false)
  const [modulesError, setModulesError] = useState('')
  const [moduleRevision, setModuleRevision] = useState(0)
  const [editingModuleId, setEditingModuleId] = useState('')
  const [lessonFile, setLessonFile] = useState(null)
  const [courseImageFile, setCourseImageFile] = useState(null)
  const [formMessage, setFormMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const courseForm = useForm({
    resolver: zodResolver(courseSchema),
    defaultValues: emptyCourseForm,
  })
  const lessonForm = useForm({
    resolver: zodResolver(lessonSchema),
    defaultValues: { title: '', content: '', sortOrder: 0, published: false },
  })
  const moduleForm = useForm({
    resolver: zodResolver(moduleSchema),
    defaultValues: emptyModuleForm,
  })
  const selectedCourse = courses.find((course) => course.id === selectedCourseId)

  useEffect(() => {
    let active = true
    supabase.from('profiles').select('role').eq('id', user.id).single().then(({ data, error }) => {
      if (!active) return
      if (error) setAdminError(error.message)
      else setIsAdmin(data.role === 'admin')
      setRoleLoading(false)
    })
    return () => { active = false }
  }, [user.id])

  useEffect(() => {
    let active = true
    if (!selectedCourseId) {
      setModules([])
      setModulesError('')
      setModulesLoading(false)
      return () => { active = false }
    }

    setModules([])
    setModulesLoading(true)
    setModulesError('')
    listCourseModules(selectedCourseId)
      .then((result) => { if (active) setModules(result) })
      .catch((cause) => { if (active) setModulesError(cause.message || 'Unable to load course modules.') })
      .finally(() => { if (active) setModulesLoading(false) })
    return () => { active = false }
  }, [selectedCourseId, moduleRevision])

  const submitCourse = async (values) => {
    setSaving(true)
    setFormMessage('')
    let uploadedPath = ''
    let databaseSaved = false
    let cleanupWarning = ''
    const oldImagePath = courses.find((course) => course.id === editingCourseId)?.image_path || ''
    try {
      let imagePath = values.imagePath || ''
      if (courseImageFile) {
        uploadedPath = await uploadAdminImage('catalog-media', courseImageFile, 'courses')
        imagePath = uploadedPath
      }
      if (editingCourseId) await updateCourse(editingCourseId, { ...values, imagePath })
      else await createCourse({ ...values, imagePath })
      databaseSaved = true
      if (uploadedPath && oldImagePath) {
        try {
          await removeCatalogImage(oldImagePath)
        } catch (cleanupError) {
          cleanupWarning = `Course saved, but the previous thumbnail could not be removed: ${cleanupError.message}`
        }
      }
      courseForm.reset(emptyCourseForm)
      setCourseImageFile(null)
      setEditingCourseId('')
      setFormMessage(cleanupWarning || (editingCourseId ? 'Course updated.' : 'Course created.'))
      refresh()
    } catch (cause) {
      if (uploadedPath && !databaseSaved) {
        try { await removeCatalogImage(uploadedPath) } catch (cleanupError) {
          setFormMessage(`${cause.message || 'Unable to save course.'} Thumbnail cleanup failed: ${cleanupError.message}`)
          setSaving(false)
          return
        }
      }
      setFormMessage(cause.message || 'Unable to save course.')
    } finally {
      setSaving(false)
    }
  }

  const submitLesson = async (values) => {
    if (!selectedCourseId) {
      setFormMessage('Choose a course before adding a lesson.')
      return
    }
    if (!values.content?.trim() && !lessonFile) {
      setFormMessage('Add lesson content or choose a media file.')
      return
    }
    setSaving(true)
    setFormMessage('')
    let uploadedPath = ''
    try {
      if (lessonFile) uploadedPath = await uploadLearningMedia(selectedCourseId, lessonFile)
      await createLesson({ ...values, courseId: selectedCourseId, mediaPath: uploadedPath })
      lessonForm.reset({ title: '', content: '', sortOrder: 0, published: false })
      setLessonFile(null)
      setFormMessage('Lesson created.')
      refresh()
    } catch (cause) {
      if (uploadedPath) {
        try {
          await deleteLearningMedia(uploadedPath)
        } catch (cleanupError) {
          setFormMessage(`${cause.message || 'Unable to create lesson.'} Media cleanup also failed: ${cleanupError.message}`)
          setSaving(false)
          return
        }
      }
      setFormMessage(cause.message || 'Unable to create lesson.')
    } finally {
      setSaving(false)
    }
  }

  const togglePublished = async (course) => {
    try {
      await setCoursePublished(course.id, !course.published)
      refresh()
    } catch (cause) {
      setFormMessage(cause.message || 'Unable to update course.')
    }
  }

  const removeCourse = async (course) => {
    if (!window.confirm(`Permanently delete "${course.title}"? Courses with existing orders or enrollments may be protected by the database.`)) return
    setSaving(true)
    setFormMessage('')
    try {
      await deleteCourseRecord(course.id)
      if (course.image_path) await removeCatalogImage(course.image_path)
      if (selectedCourseId === course.id) chooseCurriculumCourse('')
      refresh()
      setFormMessage('Course deleted.')
    } catch (cause) {
      setFormMessage(cause.message || 'Unable to delete course.')
    } finally {
      setSaving(false)
    }
  }

  const editCourse = (course) => {
    setEditingCourseId(course.id)
    courseForm.reset({
      title: course.title,
      topic: course.topic,
      summary: course.summary || course.subtitle || '',
      description: course.description || '',
      learningOutcomes: (course.learning_outcomes || course.outcomes || []).join('\n'),
      price: course.price,
      discountedPrice: course.discountedPrice ?? '',
      format: course.format || '',
      instructorName: course.instructor_name || '',
      instructorBio: course.instructor_bio || '',
      instructorPhotoUrl: course.instructor_photo_url || '',
      instructorSkills: (course.instructorSkills || []).join('\n'),
      requirements: (course.requirements || []).join('\n'),
      targetAudience: (course.targetAudience || []).join('\n'),
      imagePath: course.image_path || '',
      published: Boolean(course.published),
      featured: Boolean(course.featured),
    })
    setCourseImageFile(null)
    setFormMessage('')
  }

  const cancelCourseEdit = () => {
    setEditingCourseId('')
    courseForm.reset(emptyCourseForm)
    setCourseImageFile(null)
    setFormMessage('')
  }

  const submitModule = async (values) => {
    if (!selectedCourseId) {
      setFormMessage('Choose a course before managing its curriculum.')
      return
    }
    setSaving(true)
    setFormMessage('')
    try {
      if (editingModuleId) await updateCourseModule(editingModuleId, values)
      else await createCourseModule({ ...values, courseId: selectedCourseId })
      setEditingModuleId('')
      moduleForm.reset({ ...emptyModuleForm, sortOrder: modules.length })
      setModuleRevision((value) => value + 1)
      setFormMessage(editingModuleId ? 'Module updated.' : 'Module added.')
    } catch (cause) {
      setFormMessage(cause.message || 'Unable to save module.')
    } finally {
      setSaving(false)
    }
  }

  const editModule = (module) => {
    setEditingModuleId(module.id)
    moduleForm.reset({
      title: module.title,
      description: module.description || '',
      lessonTitles: (module.lesson_titles || module.lessonTitles || []).join('\n'),
      sortOrder: module.sort_order ?? module.sortOrder ?? 0,
    })
    setFormMessage('')
  }

  const removeModule = async (module) => {
    if (!window.confirm(`Remove "${module.title}" from this curriculum?`)) return
    setSaving(true)
    setFormMessage('')
    try {
      await deleteCourseModule(module.id)
      if (editingModuleId === module.id) {
        setEditingModuleId('')
        moduleForm.reset(emptyModuleForm)
      }
      setModuleRevision((value) => value + 1)
      setFormMessage('Module removed.')
    } catch (cause) {
      setFormMessage(cause.message || 'Unable to remove module.')
    } finally {
      setSaving(false)
    }
  }

  const addCpaCurriculum = async () => {
    if (!selectedCourseId || modules.length) return
    setSaving(true)
    setFormMessage('')
    try {
      await createCourseModules(selectedCourseId, CPA_CURRICULUM)
      setModuleRevision((value) => value + 1)
      setFormMessage('Added the 10-module CPA Marketing with AI curriculum.')
    } catch (cause) {
      setFormMessage(cause.message || 'Unable to add the CPA curriculum.')
    } finally {
      setSaving(false)
    }
  }

  const chooseCurriculumCourse = (courseId) => {
    setSelectedCourseId(courseId)
    setEditingModuleId('')
    moduleForm.reset({ ...emptyModuleForm, sortOrder: 0 })
  }

  if (roleLoading) return <main className="page-shell"><p className="loading-state"><LoaderCircle className="spin" /> Checking administrator access…</p></main>
  if (adminError) return <main className="page-shell"><div className="container inline-error" role="alert">Unable to verify administrator access: {adminError}</div></main>
  if (!isAdmin) return <main className="page-shell"><div className="container empty-state"><LockKeyhole /><h1>Administrator access required</h1><p>This account does not have the administrator role.</p><Link to="/dashboard" className="btn btn-primary">Return to learning</Link></div></main>

  return (
    <main className="page-shell admin-page"><div className="container">
      <div className="dashboard-heading"><div><span className="eyebrow dark">Administrator</span><h1>Management dashboard</h1></div></div>
      <Suspense fallback={<p className="loading-state"><LoaderCircle className="spin" /> Loading admin tools…</p>}>
        <AdminOperations userId={user.id} courses={courses} />
      </Suspense>
      {formMessage && <p className="form-message" role="status">{formMessage}</p>}
      <div className="admin-forms">
        <form className="admin-form" onSubmit={courseForm.handleSubmit(submitCourse)}>
          <h2 id="course-management">{editingCourseId ? 'Edit course' : 'Course management'}</h2>
          <label>Title<input {...courseForm.register('title')} />{courseForm.formState.errors.title && <small className="field-error">{courseForm.formState.errors.title.message}</small>}</label>
          <label>Topic<select {...courseForm.register('topic')}>{TOPICS.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
          <label>Summary<textarea rows="3" {...courseForm.register('summary')} />{courseForm.formState.errors.summary && <small className="field-error">{courseForm.formState.errors.summary.message}</small>}</label>
          <label>Course description<textarea rows="4" {...courseForm.register('description')} /></label>
          <label>Learning outcomes (one per line)<textarea rows="3" {...courseForm.register('learningOutcomes')} /></label>
          <label>Price (USD)<input type="number" min="0.01" step="0.01" {...courseForm.register('price')} />{courseForm.formState.errors.price && <small className="field-error">{courseForm.formState.errors.price.message}</small>}</label>
          <label>Discounted price (optional, USD)<input type="number" min="0.01" step="0.01" {...courseForm.register('discountedPrice')} />{courseForm.formState.errors.discountedPrice && <small className="field-error">{courseForm.formState.errors.discountedPrice.message}</small>}</label>
          <label>Course thumbnail (JPG, PNG or WebP; max 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setCourseImageFile(event.target.files?.[0] || null)} />{courseImageFile && <small>{courseImageFile.name}</small>}{editingCourseId && courseForm.getValues('imagePath') && !courseImageFile && <small>Existing thumbnail will be kept.</small>}</label>
          <label>Course format<input placeholder="Live + recorded" {...courseForm.register('format')} /></label>
          <label>Instructor name<input {...courseForm.register('instructorName')} /></label>
          <label>Instructor biography<textarea rows="3" {...courseForm.register('instructorBio')} /></label>
          <label>Instructor photo URL<input type="url" {...courseForm.register('instructorPhotoUrl')} /></label>
          <label>Instructor skills (one per line)<textarea rows="2" {...courseForm.register('instructorSkills')} /></label>
          <label>Requirements (one per line)<textarea rows="2" {...courseForm.register('requirements')} /></label>
          <label>Target audience (one per line)<textarea rows="2" {...courseForm.register('targetAudience')} /></label>
          <label className="checkbox-label"><input type="checkbox" {...courseForm.register('published')} /> Publish immediately</label>
          <label className="checkbox-label"><input type="checkbox" {...courseForm.register('featured')} /> Feature on the home page</label>
          <button className="btn btn-primary" type="submit" disabled={saving}>{editingCourseId ? 'Save course' : 'Create course'}</button>
          {editingCourseId && <button className="btn btn-ghost" type="button" onClick={cancelCourseEdit}>Cancel edit</button>}
          <div className="admin-course-list"><strong>Existing courses</strong>
            {coursesLoading ? <small>Loading courses…</small> : coursesError ? <small className="field-error">{coursesError}</small> : courses.map((course) => <div className="admin-course-list-row" key={course.id}>
              <span className={`status-dot ${course.published ? '' : 'draft'}`} />
              <span><strong>{course.title}</strong><small>{course.topic} · ${Number(course.price).toFixed(2)} · {course.published ? 'Published' : 'Draft'}</small></span>
              <button type="button" onClick={() => editCourse(course)}>Edit</button>
              <button type="button" onClick={() => togglePublished(course)}>{course.published ? 'Unpublish' : 'Publish'}</button>
              <button type="button" className="admin-danger-link" onClick={() => removeCourse(course)}>Delete</button>
            </div>)}
          </div>
        </form>
        <form id="curriculum-management" className="admin-form curriculum-admin-form" onSubmit={moduleForm.handleSubmit(submitModule)}>
          <h2>{editingModuleId ? 'Edit curriculum module' : 'Manage curriculum'}</h2>
          <label>Course<select value={selectedCourseId} onChange={(event) => chooseCurriculumCourse(event.target.value)}><option value="">Choose a course</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
          {selectedCourse && !modules.length && selectedCourse.title.toLowerCase().includes('cpa marketing') && (
            <button className="btn btn-light" type="button" disabled={saving || modulesLoading} onClick={addCpaCurriculum}>Add 10-module CPA curriculum</button>
          )}
          {modulesLoading && <p className="loading-state">Loading modules…</p>}
          {modulesError && <p className="field-error" role="alert">{modulesError}</p>}
          {modules.length > 0 && <div className="curriculum-manager-list">{modules.map((module, index) => (
            <div className="curriculum-manager-row" key={module.id || module.title}><span>{String(index + 1).padStart(2, '0')}</span><strong>{module.title}</strong><button type="button" onClick={() => editModule(module)}>Edit</button>{module.id && <button type="button" disabled={saving} onClick={() => removeModule(module)}>Remove</button>}</div>
          ))}</div>}
          <label>Module title<input {...moduleForm.register('title')} />{moduleForm.formState.errors.title && <small className="field-error">{moduleForm.formState.errors.title.message}</small>}</label>
          <label>Module description<textarea rows="2" {...moduleForm.register('description')} /></label>
          <label>Lesson outline (one title per line)<textarea rows="4" {...moduleForm.register('lessonTitles')} /></label>
          <label>Module order<input type="number" min="0" {...moduleForm.register('sortOrder')} /></label>
          <button className="btn btn-primary" type="submit" disabled={saving || !selectedCourseId || modulesLoading}>{editingModuleId ? 'Save module' : 'Add module'}</button>
          {editingModuleId && <button className="btn btn-ghost" type="button" onClick={() => { setEditingModuleId(''); moduleForm.reset({ ...emptyModuleForm, sortOrder: modules.length }) }}>Cancel edit</button>}
        </form>
        <form className="admin-form" onSubmit={lessonForm.handleSubmit(submitLesson)}>
          <h2>Add a lesson</h2>
          <label>Course<select value={selectedCourseId} onChange={(event) => chooseCurriculumCourse(event.target.value)}><option value="">Choose a course</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
          <label>Lesson title<input {...lessonForm.register('title')} />{lessonForm.formState.errors.title && <small className="field-error">{lessonForm.formState.errors.title.message}</small>}</label>
          <label>Lesson text<textarea rows="3" {...lessonForm.register('content')} />{lessonForm.formState.errors.content && <small className="field-error">{lessonForm.formState.errors.content.message}</small>}</label>
          <label>Learning media (optional)<input type="file" accept="video/mp4,video/webm,audio/mpeg,audio/mp3,application/pdf,image/*" onChange={(event) => {
            const file = event.target.files?.[0] || null
            if (file && file.size > 200 * 1024 * 1024) {
              setLessonFile(null)
              setFormMessage('Learning media must be 200 MB or smaller.')
              event.target.value = ''
              return
            }
            setLessonFile(file)
            setFormMessage('')
          }} /><small>Private course storage · maximum 200 MB per file</small></label>
          <label>Order<input type="number" min="0" {...lessonForm.register('sortOrder')} /></label>
          <label className="checkbox-label"><input type="checkbox" {...lessonForm.register('published')} /> Publish lesson</label>
          <button className="btn btn-primary" type="submit" disabled={saving || !courses.length}>Add lesson</button>
        </form>
      </div>
    </div></main>
  )
}

function Learning() {
  const { courseId } = useParams()
  const { user } = useAuth()
  const [course, setCourse] = useState(null)
  const [lessons, setLessons] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([getCourse(courseId), getCourseLessons(courseId, user?.id)])
      .then(async ([courseData, lessonData]) => {
        if (!active) return
        const lessonsWithUrls = await Promise.all(lessonData.map(async (lesson) => {
          if (!lesson.media_path) return lesson
          const mediaUrl = /^https?:\/\//i.test(lesson.media_path)
            ? lesson.media_path
            : await getLearningMediaUrl(lesson.media_path)
          return { ...lesson, mediaUrl }
        }))
        if (!active) return
        setCourse(courseData)
        setLessons(lessonsWithUrls)
      })
      .catch((cause) => { if (active) setError(cause.message || 'Unable to load course lessons.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [courseId, user?.id])

  const completeLesson = async (lessonId) => {
    setNotice('')
    try {
      await markLessonComplete(user.id, lessonId)
      setNotice('Lesson marked complete.')
    } catch (cause) {
      setNotice(cause.message || 'Unable to save lesson progress.')
    }
  }

  if (loading) return <main className="page-shell"><p className="loading-state"><LoaderCircle className="spin" /> Loading lessons…</p></main>
  if (error || !course) return <main className="page-shell"><div className="container inline-error" role="alert">{error || 'Course not found.'}</div></main>

  return (
    <main className="page-shell learning-page"><div className="container">
      <Link to="/dashboard" className="text-link">← Back to my learning</Link>
      <div className="page-heading"><span className="eyebrow dark">{course.topic}</span><h1>{course.title}</h1><p>{course.subtitle}</p></div>
      {notice && <p className="form-message" role="status">{notice}</p>}
      {lessons.length
        ? <div className="lesson-list">{lessons.map((lesson, index) => <article className="lesson-row" key={lesson.id}>
          <div className="lesson-number">{String(index + 1).padStart(2, '0')}</div>
          <div><h2>{lesson.title}</h2><p>{lesson.content}</p>{lesson.mediaUrl && <a href={lesson.mediaUrl} target="_blank" rel="noreferrer">Open lesson media <ArrowRight size={14} /></a>}</div>
          <button className="btn btn-primary" onClick={() => completeLesson(lesson.id)}>Mark complete <Check size={16} /></button>
        </article>)}</div>
        : <div className="empty-state"><BookOpen /><h2>Lessons are being prepared</h2><p>This course does not have any published lessons yet.</p></div>}
    </div></main>
  )
}

function SetupPage() {
  return (
    <main className="page-shell"><div className="container empty-state setup-state">
      <LockKeyhole /><h1>Connect Firebase Authentication</h1>
      <p>Set the Firebase web app values in <code>.env.local</code>, enable Email/Password sign-in in Firebase Console, and restart Vite.</p>
      <Link to="/catalog" className="btn btn-primary">Browse preview catalog</Link>
    </div></main>
  )
}

function DataMigrationPage() {
  return (
    <main className="page-shell"><div className="container empty-state setup-state">
      <LockKeyhole /><h1>Firebase data migration in progress</h1>
      <p>Your account is authenticated with Firebase, but course, blog, enrollment, and payment data still use Supabase. These protected features will be available after their Firebase migration is complete.</p>
      <Link to="/" className="btn btn-primary">Return to MagnetHub</Link>
    </div></main>
  )
}

function CheckoutSuccess() {
  return (
    <main className="page-shell"><div className="container empty-state setup-state">
      <Check /><h1>Checkout submitted</h1>
      <p>Your course access will appear after Stripe’s verified payment notification is processed. A redirect alone does not grant enrollment.</p>
      <Link to="/dashboard" className="btn btn-primary">Go to my learning</Link>
    </div></main>
  )
}

function ProtectedRoute({ children }) {
  const { user, profile, loading, profileLoading, authError, isConfigured, isDataConfigured } = useAuth()
  const location = useLocation()
  if (!isConfigured) return <SetupPage />
  if (loading || (user && profileLoading)) return <main className="page-shell"><p className="loading-state"><LoaderCircle className="spin" /> Checking your account…</p></main>
  if (authError) return <main className="page-shell"><div className="container inline-error" role="alert">Unable to check your account: {authError}</div></main>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (!isDataConfigured) return <DataMigrationPage />
  if (profile?.account_status !== 'active') return <main className="page-shell"><div className="container empty-state"><LockKeyhole /><h1>Account access unavailable</h1><p>Your account is not active. Contact the platform administrator for help.</p></div></main>
  if (location.pathname.startsWith('/admin') && profile.role !== 'admin') return <main className="page-shell"><div className="container empty-state"><LockKeyhole /><h1>Administrator access required</h1><p>This account does not have the administrator role.</p><Link to="/dashboard" className="btn btn-primary">Return to learning</Link></div></main>
  if ((location.pathname.startsWith('/student') || location.pathname.startsWith('/learn')) && profile.role !== 'learner') return <main className="page-shell"><div className="container empty-state"><LockKeyhole /><h1>Student access required</h1><p>This account does not have student access.</p><Link to="/admin/dashboard" className="btn btn-primary">Go to administrator dashboard</Link></div></main>
  return <>
    {location.state?.authNotice && <div className="container"><p className="form-message" role="status">{location.state.authNotice}</p></div>}
    {children}
  </>
}

function LegacyAuthRedirect() {
  const location = useLocation()
  return <Navigate to="/login" replace state={location.state} />
}

function Footer({ siteSettings }) {
  const whatsappUrl = siteSettings?.whatsapp_number
    ? `https://wa.me/${siteSettings.whatsapp_number.replace(/\D/g, '')}`
    : ''
  return (
    <footer>
      <div className="container footer-grid">
        <div><Logo settings={siteSettings} /><p>Practical digital skills and learning support for your next step.</p></div>
        <div><strong>Explore</strong><Link to="/courses">All courses</Link><Link to="/catalog">Course catalog</Link><Link to="/payment-guide">How to enroll</Link></div>
        <div><strong>MagnetHub</strong><Link to="/about">About us</Link><Link to="/success-stories">Success stories</Link><Link to="/blog">Blog & guides</Link><Link to="/login">Login</Link></div>
        <div><strong>Contact & community</strong>
          {siteSettings?.contact_email && <a href={`mailto:${siteSettings.contact_email}`}>{siteSettings.contact_email}</a>}
          {siteSettings?.contact_phone && <a href={`tel:${siteSettings.contact_phone}`}>{siteSettings.contact_phone}</a>}
          {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer">WhatsApp support</a>}
          {siteSettings?.telegram_url && <a href={siteSettings.telegram_url} target="_blank" rel="noreferrer">Telegram</a>}
          {siteSettings?.facebook_url && <a href={siteSettings.facebook_url} target="_blank" rel="noreferrer">Facebook</a>}
          {siteSettings?.instagram_url && <a href={siteSettings.instagram_url} target="_blank" rel="noreferrer">Instagram</a>}
          {siteSettings?.youtube_url && <a href={siteSettings.youtube_url} target="_blank" rel="noreferrer">YouTube</a>}
          {!siteSettings?.contact_email && !siteSettings?.contact_phone && !whatsappUrl && !siteSettings?.telegram_url && !siteSettings?.facebook_url && !siteSettings?.instagram_url && !siteSettings?.youtube_url && <span>No contact or community channels are configured.</span>}
        </div>
      </div>
      <div className="container footer-bottom"><span>© {CURRENT_YEAR} {siteSettings?.brand_name || 'MagnetHub'}</span><div><Link to="/privacy-policy">Privacy Policy</Link><Link to="/terms">Terms & Conditions</Link></div></div>
    </footer>
  )
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [siteSettings, setSiteSettings] = useState(() => isSupabaseConfigured ? null : EMPTY_SITE_SETTINGS)
  const [siteSettingsError, setSiteSettingsError] = useState('')
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    getSiteSettings()
      .then((result) => { if (active) setSiteSettings(result) })
      .catch((cause) => { if (active) setSiteSettingsError(cause.message || 'Unable to load website settings.') })
    return () => { active = false }
  }, [])
  return (
    <BrowserRouter>
      <AuthProvider>
        <Header menuOpen={menuOpen} setMenuOpen={setMenuOpen} siteSettings={siteSettings} />
        <AnimatedRoutes siteSettings={siteSettings} siteSettingsError={siteSettingsError} />
        <Footer siteSettings={siteSettings} />
      </AuthProvider>
    </BrowserRouter>
  )
}

function AnimatedRoutes({ siteSettings, siteSettingsError }) {
  const location = useLocation()
  const shouldReduceMotion = useReducedMotion()
  const lastAnalyticsLocation = useRef('')

  useEffect(() => {
    const analyticsLocation = `${location.pathname}${location.search}${location.hash}`
    if (lastAnalyticsLocation.current === analyticsLocation) return
    lastAnalyticsLocation.current = analyticsLocation

    const isPrivateRoute = /^\/(login|register|forgot-password|reset-password|dashboard|admin|student|learn|checkout)(\/|$)/.test(location.pathname)
    if (isPrivateRoute || location.search || location.hash) return

    logFirebasePageView(location.pathname).catch((error) => {
      console.error('Firebase Analytics could not record this page view.', error)
    })
  }, [location.pathname, location.search, location.hash])

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        className="route-transition"
        key={location.pathname}
        initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: "easeOut" }}
      >
        <RouteErrorBoundary key={location.pathname}>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes location={location}>
              <Route path="/" element={<Home siteSettings={siteSettings} />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/success-stories" element={<SuccessStoriesPage />} />
              <Route path="/contact" element={<ContactPage siteSettings={siteSettings} />} />
              <Route path="/payment-guide" element={<PaymentGuidePage siteSettings={siteSettings} />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/404" element={<NotFoundPage />} />
              <Route path="/blog" element={<BlogListing />} />
              <Route path="/blog/:slug" element={<BlogArticle />} />
              <Route path="/catalog" element={<Catalog />} />
              <Route path="/courses/:slug" element={<CourseDetail siteSettings={siteSettings} siteSettingsError={siteSettingsError} />} />
              <Route path="/login" element={<AuthPage key="login" mode="login" />} />
              <Route path="/register" element={<AuthPage key="register" mode="register" />} />
              <Route path="/forgot-password" element={<AuthPage key="forgot-password" mode="forgot-password" />} />
              <Route path="/reset-password" element={<AuthPage key="reset-password" mode="reset-password" />} />
              <Route path="/auth" element={<LegacyAuthRedirect />} />
              <Route path="/checkout/success" element={<ProtectedRoute><CheckoutSuccess /></ProtectedRoute>} />
              <Route path="/student/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/dashboard" element={<Navigate to="/student/dashboard" replace />} />
              <Route path="/learn/:courseId" element={<ProtectedRoute><Learning /></ProtectedRoute>} />
              <Route path="/admin/dashboard" element={<ProtectedRoute><Admin /></ProtectedRoute>} />
              <Route path="/admin/blog" element={<ProtectedRoute><BlogManagement /></ProtectedRoute>} />
              <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>
      </motion.div>
    </AnimatePresence>
  )
}