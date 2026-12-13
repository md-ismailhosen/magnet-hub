import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, BadgeCheck, BookOpen, Check, CheckCircle2,
  ChevronDown, CircleUserRound, Clock3, GraduationCap, ListChecks,
  LockKeyhole, Play, UploadCloud, Users, X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthProvider'
import { getCourse, getCourseModules, listCourses } from '../../services/courseService'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import './CourseDetailsPage.css'
import { AnimatedButton } from '../../components/common/AnimatedControls.jsx'
import AnimatedSection from '../../components/common/AnimatedSection.jsx'
import PageMetadata from '../../components/common/PageMetadata.jsx'

const courseFaqs = [
  ['How do I enroll in this course?', 'Select Enroll Now and follow the available payment instructions. Course access is granted only after payment verification.'],
  ['Is this course live or recorded?', 'The course format is shown near the title. Check the course updates for the latest class schedule and recorded lessons.'],
  ['When will I get access?', 'Access is enabled after the MagnetHub team verifies your payment.'],
  ['Can I ask questions while learning?', 'Use the support contact listed on the MagnetHub site for course and enrollment questions.'],
]

function formatCoursePrice(course, amount) {
  if (course.currency?.toLowerCase() === 'bdt') return `৳${Number(amount).toLocaleString('en-BD')}`
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: (course.currency || 'usd').toUpperCase(),
    maximumFractionDigits: 2,
  }).format(Number(amount))
}

function CourseVisual({ course, className = '' }) {
  return (
    <div className={`course-detail-visual ${course.accent || 'blue'} ${className}`}>
      {course.imageUrl
        ? <img src={course.imageUrl} alt="" />
        : <><div className="course-detail-visual-grid" /><GraduationCap size={64} aria-hidden="true" /></>}
    </div>
  )
}

function CourseDetailsPage({ siteSettings, siteSettingsError }) {
  const shouldReduceMotion = useReducedMotion()
  const { slug } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, profile } = useAuth()
  const [course, setCourse] = useState(null)
  const [modules, setModules] = useState([])
  const [relatedCourses, setRelatedCourses] = useState([])
  const [availableCourses, setAvailableCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [enrollmentOpen, setEnrollmentOpen] = useState(false)
  const [enrollmentSuccess, setEnrollmentSuccess] = useState(null)
  const [submittingEnrollment, setSubmittingEnrollment] = useState(false)
  const [enrollmentError, setEnrollmentError] = useState('')
  const [enrollmentForm, setEnrollmentForm] = useState({
    fullName: '',
    whatsappNumber: '',
    email: '',
    courseId: '',
    courseTitle: '',
    paymentMethod: '',
    transactionId: '',
    screenshot: null,
  })

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setCourse(null)
    Promise.resolve()
      .then(() => getCourse(slug))
      .then(async (result) => {
        if (!active) return
        if (!result) {
          setCourse(null)
          return
        }
        setCourse(result)
        const [moduleData, courseData] = await Promise.all([
          getCourseModules(result.id),
          listCourses(),
        ])
        if (!active) return
        setModules(moduleData)
        setRelatedCourses(courseData.filter((item) => item.id !== result.id).slice(0, 3))
        setAvailableCourses(courseData)
        setEnrollmentForm((current) => ({
          ...current,
          courseId: result.isSample ? '' : result.id,
          courseTitle: result.title,
        }))
      })
      .catch((cause) => {
        if (active) setError(cause.message || 'Unable to load course details.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [slug])

  useEffect(() => {
    if (!user || searchParams.get('enroll') !== '1') return
    setEnrollmentOpen(true)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('enroll')
    setSearchParams(nextParams, { replace: true })
  }, [user, searchParams, setSearchParams])

  useEffect(() => {
    if (!user) return
    setEnrollmentForm((current) => ({
      ...current,
      fullName: current.fullName || profile?.display_name || user.user_metadata?.display_name || '',
      email: user.email || current.email,
    }))
  }, [user, profile?.display_name])

  const openEnrollment = () => {
    if (!user && isSupabaseConfigured) {
      navigate('/login', {
        state: {
          from: {
            pathname: location.pathname,
            search: '?enroll=1',
          },
        },
      })
      return
    }
    setEnrollmentSuccess(null)
    setEnrollmentError('')
    setEnrollmentOpen(true)
  }

  const updateEnrollmentForm = (field, value) => {
    setEnrollmentForm((current) => ({ ...current, [field]: value }))
  }

  const selectEnrollmentCourse = (value) => {
    const selected = availableCourses.find((item) => item.id === value)
    setEnrollmentForm((current) => ({
      ...current,
      courseId: value,
      courseTitle: selected?.title || '',
    }))
  }

  const submitEnrollment = async (event) => {
    event.preventDefault()
    setEnrollmentError('')

    if (!isSupabaseConfigured) {
      setEnrollmentError('Enrollment submission is unavailable until Supabase is configured.')
      return
    }
    if (!user) {
      setEnrollmentError('Sign in or create a student account before submitting an enrollment.')
      return
    }

    const selectedCourse = availableCourses.find((item) => item.id === enrollmentForm.courseId) || course
    const paymentAccount = {
      bKash: siteSettings?.bkash_number,
      Nagad: siteSettings?.nagad_number,
      Rocket: siteSettings?.rocket_number,
    }[enrollmentForm.paymentMethod]
    if (!paymentAccount) {
      setEnrollmentError('The selected payment account is not configured. Please contact support before sending payment.')
      return
    }

    if (!enrollmentForm.fullName.trim() || !enrollmentForm.whatsappNumber.trim()
      || !enrollmentForm.email.trim() || !enrollmentForm.courseTitle
      || !enrollmentForm.paymentMethod || !enrollmentForm.transactionId.trim()
      || !enrollmentForm.screenshot) {
      setEnrollmentError('Please complete every field and attach a payment screenshot.')
      return
    }

    const screenshot = enrollmentForm.screenshot
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(screenshot.type)) {
      setEnrollmentError('Please upload a JPG, PNG, or WebP screenshot.')
      return
    }
    if (screenshot.size > 5 * 1024 * 1024) {
      setEnrollmentError('The payment screenshot must be 5 MB or smaller.')
      return
    }

    setSubmittingEnrollment(true)
    const reference = `MH-${new Date().getFullYear()}-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`

    try {
      const client = supabase
      const extension = screenshot.name.split('.').pop()?.toLowerCase() || 'jpg'
      const screenshotPath = `${user.id}/${reference}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await client.storage
        .from('payment-screenshots')
        .upload(screenshotPath, screenshot, {
          cacheControl: '3600',
          upsert: false,
          contentType: screenshot.type,
        })
      if (uploadError) throw uploadError

      const { error: insertError } = await client
        .from('course_enrollments')
        .insert({
          enrollment_reference: reference,
          full_name: enrollmentForm.fullName.trim(),
          whatsapp_number: enrollmentForm.whatsappNumber.trim(),
          email: enrollmentForm.email.trim(),
          learner_id: user.id,
          course_id: enrollmentForm.courseId || null,
          course_title: enrollmentForm.courseTitle,
          amount: Math.round(Number(selectedCourse.discountedPrice || selectedCourse.price || 0) * 100),
          currency: (selectedCourse.currency || 'usd').toLowerCase(),
          payment_method: enrollmentForm.paymentMethod,
          transaction_id: enrollmentForm.transactionId.trim(),
          payment_screenshot_path: screenshotPath,
          status: 'pending',
        })
      if (insertError) {
        await client.storage.from('payment-screenshots').remove([screenshotPath])
        throw insertError
      }

      setEnrollmentSuccess({
        reference,
        courseTitle: enrollmentForm.courseTitle,
      })
    } catch (cause) {
      setEnrollmentError(cause.message || 'Unable to submit your enrollment. Please try again.')
    } finally {
      setSubmittingEnrollment(false)
    }
  }

  if (loading) return <main className="page-shell"><p className="loading-state">Loading course…</p></main>
  if (error || !course) {
    return <main className="page-shell"><div className="container inline-error" role="alert">{error || 'Course not found.'}<Link to="/catalog"> Return to catalog</Link></div></main>
  }

  const price = course.discountedPrice || course.price
  const courseFormat = course.format || 'Course format to be announced'
  const selectedEnrollmentCourse = availableCourses.find((item) => item.id === enrollmentForm.courseId) || course
  const selectedPaymentAccount = {
    bKash: siteSettings?.bkash_number,
    Nagad: siteSettings?.nagad_number,
    Rocket: siteSettings?.rocket_number,
  }[enrollmentForm.paymentMethod]
  const whatsappSupportUrl = siteSettings?.whatsapp_number
    ? `https://wa.me/${siteSettings.whatsapp_number.replace(/\D/g, '')}`
    : ''

  return (
    <main className="course-details-page">
      <PageMetadata
        title={`${course.title} | MagnetHub`}
        description={(course.subtitle || course.description || `Explore ${course.title} at MagnetHub.`).slice(0, 160)}
        path={`/courses/${encodeURIComponent(course.slug || course.id)}`}
        image={course.imageUrl}
      />
      <section className="course-detail-hero">
        <div className="container">
          <Link className="course-back-link" to="/catalog"><ArrowLeft size={15} /> All courses</Link>
          <div className="course-detail-banner">
            <CourseVisual course={course} className="banner-visual" />
            <div className="course-detail-banner-content">
              <span className="course-detail-topic">{course.topic}</span>
              <h1>{course.title}</h1>
              <p>{course.subtitle || course.description || 'Review the curriculum, requirements and enrollment details below.'}</p>
              <div className="course-detail-meta">
                <span><Play size={14} /> {courseFormat}</span>
                <span><Clock3 size={14} /> {course.duration}</span>
                {course.level && <span><GraduationCap size={15} /> {course.level}</span>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container course-detail-layout">
        <div className="course-detail-content">
          {(course.description || course.subtitle) && <AnimatedSection className="course-detail-section">
            <span className="course-detail-kicker">Course overview</span>
            <h2>What this course covers</h2>
            <p className="course-detail-body">{course.description || course.subtitle}</p>
          </AnimatedSection>}

          {course.outcomes?.length > 0 && <AnimatedSection className="course-detail-section">
            <span className="course-detail-kicker">Learning outcomes</span>
            <h2>What you will learn</h2>
            <ul className="course-outcome-list">{course.outcomes.map((outcome) => <li key={outcome}><Check size={16} />{outcome}</li>)}</ul>
          </AnimatedSection>}

          {modules.length > 0 && <AnimatedSection className="course-detail-section" id="curriculum">
            <span className="course-detail-kicker">Course curriculum</span>
            <h2>Modules and lessons</h2>
            <div className="course-module-list">{modules.map((module, index) => {
              const lessonTitles = module.lessonTitles || module.lesson_titles || []
              return (
                <details className="course-module" key={module.id || module.title} open={index === 0}>
                  <summary><span className="course-module-number">{String(index + 1).padStart(2, '0')}</span><span className="course-module-heading"><strong>{module.title}</strong><small>{lessonTitles.length} lessons</small></span><ChevronDown size={18} /></summary>
                  {module.description && <p className="course-module-description">{module.description}</p>}
                  {lessonTitles.length > 0 && <ol>{lessonTitles.map((title, lessonIndex) => <li key={`${title}-${lessonIndex}`}>{title}</li>)}</ol>}
                </details>
              )
            })}</div>
          </AnimatedSection>}

          {course.requirements?.length > 0 && <AnimatedSection className="course-detail-section">
            <span className="course-detail-kicker">Before you begin</span>
            <h2>Requirements</h2>
            <ul className="course-simple-list">{course.requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}</ul>
          </AnimatedSection>}

          {course.targetAudience?.length > 0 && <AnimatedSection className="course-detail-section">
            <span className="course-detail-kicker">Is this course for you?</span>
            <h2>Who should take this course</h2>
            <ul className="course-simple-list">{course.targetAudience.map((audience) => <li key={audience}>{audience}</li>)}</ul>
          </AnimatedSection>}

          {course.instructor_name && <AnimatedSection className="course-detail-section course-instructor-section">
            <span className="course-detail-kicker">Your instructor</span>
            <div className="course-instructor-card">
              {course.instructor_photo_url
                ? <img src={course.instructor_photo_url} alt={course.instructor_name} />
                : <div className="course-instructor-placeholder"><CircleUserRound size={52} /></div>}
              <div><h3>{course.instructor_name}</h3>{course.instructor_bio && <p>{course.instructor_bio}</p>}
                {course.instructorSkills?.length > 0 && <div className="course-instructor-skills">{course.instructorSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
              </div>
            </div>
          </AnimatedSection>}

          <AnimatedSection className="course-detail-section">
            <span className="course-detail-kicker">Need to know</span>
            <h2>Course FAQs</h2>
            <div className="course-detail-faq">{courseFaqs.map(([question, answer]) => (
              <details key={question}><summary>{question}<ChevronDown size={17} /></summary><p>{answer}</p></details>
            ))}</div>
          </AnimatedSection>
        </div>

        <aside className="course-detail-sidebar">
          <div className="course-purchase-panel">
            <CourseVisual course={course} className="purchase-visual" />
            <div className="course-purchase-copy">
              <span className="course-detail-kicker">Course access</span>
              {course.discountedPrice && <del>{formatCoursePrice(course, course.price)}</del>}
              <strong className="course-detail-price">{formatCoursePrice(course, price)}</strong>
              {course.discountedPrice && <span className="course-discount">Special price</span>}
              <span className="course-purchase-format"><BookOpen size={15} /> {courseFormat}</span>
              <AnimatedButton className="btn btn-primary btn-lg" onClick={openEnrollment}>
                Enroll Now <ArrowRight size={17} />
              </AnimatedButton>
              <small className="course-checkout-note"><LockKeyhole size={13} /> Manual payment verification</small>
            </div>
          </div>

          <div className="course-includes">
            <h3>This course includes</h3>
            {modules.length > 0 && <span><ListChecks size={16} /> {modules.length} curriculum modules</span>}
            <span><Clock3 size={16} /> {course.duration}</span>
            <span><Users size={16} /> {course.level || 'All experience levels'}</span>
            <span><BadgeCheck size={16} /> Access after payment verification</span>
          </div>
        </aside>
      </div>

      {relatedCourses.length > 0 && <AnimatedSection className="course-related-section">
        <div className="container">
          <div className="course-related-heading"><div><span className="course-detail-kicker">Keep learning</span><h2>Related courses</h2></div><Link to="/catalog">View all courses <ArrowRight size={15} /></Link></div>
          <div className="course-related-grid">{relatedCourses.map((related) => (
            <Link className="course-related-card" to={`/courses/${encodeURIComponent(related.slug || related.id)}`} key={related.id}>
              <span>{related.topic}</span><strong>{related.title}</strong><small>{related.subtitle}</small>
            </Link>
          ))}</div>
        </div>
      </AnimatedSection>}
      {!isSupabaseConfigured && <div className="container course-preview-warning" role="status">Preview course details and curriculum are sample content. Configure Supabase to publish the live catalog.</div>}
      <AnimatePresence initial={false}>
        {enrollmentOpen && (
        <motion.div
          className="enrollment-modal-backdrop"
          role="presentation"
          key="enrollment-backdrop"
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEnrollmentOpen(false)
          }}
        >
          <motion.section
            className="enrollment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="enrollment-title"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.99 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: "easeOut" }}
          >
            <AnimatedButton className="enrollment-modal-close" type="button" aria-label="Close enrollment form" onClick={() => setEnrollmentOpen(false)}>
              <X size={19} />
            </AnimatedButton>
            {enrollmentSuccess ? (
              <div className="enrollment-success" role="status">
                <span className="enrollment-success-icon"><CheckCircle2 size={34} /></span>
                <span className="course-detail-kicker">Submission successful</span>
                <h2 id="enrollment-title">Your enrollment is pending</h2>
                <p>{enrollmentSuccess.courseTitle}</p>
                {!isSupabaseConfigured && <p className="enrollment-preview-note">Preview mode: Supabase is not configured, so this submission was not sent to a database.</p>}
                <div className="enrollment-reference">
                  <span>Enrollment reference</span>
                  <strong>{enrollmentSuccess.reference}</strong>
                </div>
                <div className="whatsapp-support">
                  <strong>WhatsApp support</strong>
                  <p>Open the official MagnetHub WhatsApp support line and send:</p>
                  <ul>
                    <li>This enrollment reference</li>
                    <li>Your full name</li>
                    <li>Your selected course</li>
                  </ul>
                  {whatsappSupportUrl && <a href={whatsappSupportUrl} target="_blank" rel="noreferrer">Open WhatsApp support <ArrowRight size={13} /></a>}
                </div>
                <AnimatedButton className="btn btn-primary btn-lg" type="button" onClick={() => setEnrollmentOpen(false)}>Done</AnimatedButton>
              </div>
            ) : (
              <form className="enrollment-form" onSubmit={submitEnrollment}>
                <div className="enrollment-form-heading">
                  <span className="course-detail-kicker">Secure enrollment</span>
                  <h2 id="enrollment-title">Complete your enrollment</h2>
                  <p>Submit your payment details for admin verification.</p>
                </div>
                <div className="enrollment-form-grid">
                  <label>
                    <span>Full Name</span>
                    <input
                      type="text"
                      value={enrollmentForm.fullName}
                      onChange={(event) => updateEnrollmentForm('fullName', event.target.value)}
                      placeholder="Your full name"
                      autoComplete="name"
                    />
                  </label>
                  <label>
                    <span>WhatsApp Number</span>
                    <input
                      type="tel"
                      value={enrollmentForm.whatsappNumber}
                      onChange={(event) => updateEnrollmentForm('whatsappNumber', event.target.value)}
                      placeholder="+880 1XXX-XXXXXX"
                      autoComplete="tel"
                    />
                  </label>
                  <label>
                    <span>Email Address</span>
                    <input
                      type="email"
                      value={enrollmentForm.email}
                      onChange={(event) => updateEnrollmentForm('email', event.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      readOnly={Boolean(user)}
                    />
                  </label>
                  <label>
                    <span>Selected Course</span>
                    <select
                      value={enrollmentForm.courseId || course.id}
                      onChange={(event) => selectEnrollmentCourse(event.target.value)}
                    >
                      {availableCourses.map((item) => (
                        <option value={item.id} key={item.id}>{item.title}</option>
                      ))}
                      {course.isSample && <option value={course.id}>{course.title}</option>}
                    </select>
                  </label>
                  <fieldset className="enrollment-payment-methods">
                    <legend>Payment Method</legend>
                    <div>
                      {['bKash', 'Nagad', 'Rocket'].map((method) => (
                        <label key={method} className={enrollmentForm.paymentMethod === method ? 'selected' : ''}>
                          <input
                            type="radio"
                            name="paymentMethod"
                            value={method}
                            checked={enrollmentForm.paymentMethod === method}
                            onChange={(event) => updateEnrollmentForm('paymentMethod', event.target.value)}
                          />
                          <span>{method}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="enrollment-payment-instructions" role="status">
                    {enrollmentForm.paymentMethod
                      ? selectedPaymentAccount
                        ? <>
                          <strong>Send Money with {enrollmentForm.paymentMethod}</strong>
                          <span>Send {formatCoursePrice(selectedEnrollmentCourse, selectedEnrollmentCourse.discountedPrice || selectedEnrollmentCourse.price)} to <b>{selectedPaymentAccount}</b>.</span>
                          <small>After completing Send Money in your wallet, enter the transaction ID below and attach its screenshot. Your enrollment remains Pending until an admin verifies the payment.</small>
                        </>
                        : <><strong>{siteSettingsError ? 'Payment details unavailable' : 'Payment account not configured'}</strong><span>{siteSettingsError || 'Contact MagnetHub support before sending payment. Do not send funds until an account number is shown here.'}</span></>
                      : <><strong>Manual Send Money payment</strong><span>Select bKash, Nagad, or Rocket to see the configured account and course amount.</span></>}
                    {!isSupabaseConfigured && <small>Preview only: configure Supabase to enable real enrollment submissions.</small>}
                  </div>
                  <label>
                    <span>Transaction ID</span>
                    <input
                      type="text"
                      value={enrollmentForm.transactionId}
                      onChange={(event) => updateEnrollmentForm('transactionId', event.target.value)}
                      placeholder="Enter transaction reference"
                    />
                  </label>
                  <label className="enrollment-upload">
                    <span>Payment Screenshot</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => updateEnrollmentForm('screenshot', event.target.files?.[0] || null)}
                    />
                    <div>
                      <UploadCloud size={21} />
                      <strong>{enrollmentForm.screenshot ? enrollmentForm.screenshot.name : 'Choose a screenshot'}</strong>
                      <small>JPG, PNG or WebP · Max 5 MB</small>
                    </div>
                  </label>
                </div>
                {enrollmentError && <p className="inline-error" role="alert">{enrollmentError}</p>}
                <AnimatedButton className="btn btn-primary btn-lg enrollment-submit" type="submit" disabled={submittingEnrollment || !isSupabaseConfigured || !user || !selectedPaymentAccount}>
                  {submittingEnrollment ? 'Submitting…' : !user ? 'Sign in to submit' : !isSupabaseConfigured ? 'Supabase setup required' : !selectedPaymentAccount ? 'Payment details unavailable' : 'Submit for verification'} <ArrowRight size={17} />
                </AnimatedButton>
              </form>
            )}
          </motion.section>
        </motion.div>
        )}
      </AnimatePresence>
    </main>
  )
}

export default CourseDetailsPage
