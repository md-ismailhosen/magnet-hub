import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import {
  ArrowRight, BadgeCheck, BookOpen, ChevronRight, CircleUserRound,
  Clock3, GraduationCap, HeartHandshake, Mail, MapPin, MessageCircle,
  ShieldCheck, Target, WalletCards,
} from 'lucide-react'
import { isSupabaseConfigured } from '../lib/supabase'
import { listCourses } from '../services/courseService'
import { SAMPLE_COURSES } from '../data/courses'
import './PublicPages.css'
import AnimatedSection from '../components/common/AnimatedSection.jsx'
import { AnimatedButton, AnimatedLink } from '../components/common/AnimatedControls.jsx'
import PageMetadata from '../components/common/PageMetadata.jsx'

function PageMeta({ title, description, path }) {
  return <PageMetadata title={title} description={description} path={path} />
}

function PageHero({ eyebrow, title, text, children }) {
  return (
    <header className="additional-page-hero">
      <div className="container additional-hero-layout">
        <div>
          <span className="additional-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
        {children && <div className="additional-hero-aside">{children}</div>}
      </div>
    </header>
  )
}

export function AboutPage() {
  return (
    <main className="additional-page">
      <PageMeta title="About MagnetHub" description="Learn about MagnetHub's mission to make practical digital skills accessible." path="/about" />
      <PageHero eyebrow="About MagnetHub" title="Helping learners turn curiosity into capability." text="MagnetHub is a focused digital learning platform for people who want practical skills, clear guidance and a transparent path to enrollment.">
        <div className="additional-hero-mark"><HeartHandshake size={42} /><span>Learn with purpose</span></div>
      </PageHero>
      <AnimatedSection className="additional-section">
        <div className="container additional-story-grid">
          <div><span className="additional-kicker">Our mission</span><h2>Make useful learning easier to start</h2></div>
          <div className="additional-story-copy"><p>We organize education around real needs: understandable lessons, practical exercises and a visible process for course access.</p><p>Our approach is built for independent learners who want to build confidence one course, one project and one skill at a time.</p></div>
        </div>
      </AnimatedSection>
      <AnimatedSection className="additional-section soft">
        <div className="container">
          <div className="additional-section-heading"><span className="additional-kicker">What guides us</span><h2>Values that shape the learning experience</h2></div>
          <div className="additional-value-grid">
            {[
              [Target, 'Clarity', 'Straightforward course paths and transparent requirements.'],
              [GraduationCap, 'Practical learning', 'Lessons designed around useful, repeatable skills.'],
              [ShieldCheck, 'Trust', 'Clear payment verification and responsible communication.'],
              [HeartHandshake, 'Support', 'Helpful guidance when learners need a next step.'],
            ].map(([Icon, title, text]) => <article key={title}><span><Icon size={21} /></span><h3>{title}</h3><p>{text}</p></article>)}
          </div>
        </div>
      </AnimatedSection>
      <AnimatedSection className="additional-section">
        <div className="container additional-cta-panel"><div><span className="additional-kicker">Start learning</span><h2>Find a course that matches your goal</h2></div><AnimatedLink className="additional-button primary" to="/courses">Explore courses <ArrowRight size={16} /></AnimatedLink></div>
      </AnimatedSection>
    </main>
  )
}

export function CoursesPage() {
  const shouldReduceMotion = useReducedMotion()
  const [courses, setCourses] = useState(isSupabaseConfigured ? [] : SAMPLE_COURSES)
  const [topic, setTopic] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(isSupabaseConfigured)

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    listCourses()
      .then((result) => { if (active) setCourses(result) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const topics = useMemo(() => [...new Set(courses.map((course) => course.topic).filter(Boolean))], [courses])
  const filtered = useMemo(() => courses.filter((course) => {
    const matchesTopic = !topic || course.topic === topic
    const search = query.trim().toLowerCase()
    const matchesSearch = !search || [course.title, course.subtitle, course.topic].some((value) => value?.toLowerCase().includes(search))
    return matchesTopic && matchesSearch
  }), [courses, topic, query])

  return (
    <main className="additional-page courses-page">
      <PageMeta title="Explore Courses | MagnetHub" description="Explore practical courses in digital marketing, freelancing and AI-powered skills." path="/courses" />
      <PageHero eyebrow="Course catalog" title="Build skills for what comes next." text="Explore a focused collection of practical courses for digital marketing, freelancing and AI-assisted work." />
      <AnimatedSection className="additional-section catalog-section">
        <div className="container">
          <div className="course-catalog-controls">
            <label><span>Search courses</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title or topic" /></label>
            <div className="course-topic-controls" aria-label="Filter courses by topic">
              <AnimatedButton type="button" className={!topic ? 'active' : ''} onClick={() => setTopic('')}>All</AnimatedButton>
              {topics.map((item) => <AnimatedButton type="button" key={item} className={topic === item ? 'active' : ''} onClick={() => setTopic(item)}>{item}</AnimatedButton>)}
            </div>
          </div>
          {loading ? <p className="additional-loading">Loading courses…</p> : filtered.length ? (
            <div className="course-catalog-grid">{filtered.map((course) => (
              <motion.article
                className="course-catalog-card"
                key={course.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.28 }}
              >
                <div className={`course-catalog-art ${course.accent || 'blue'}`}><BookOpen size={38} /><span>{course.topic}</span></div>
                <div className="course-catalog-copy"><span>{course.topic}</span><h2><Link to={`/courses/${encodeURIComponent(course.slug || course.id)}`}>{course.title}</Link></h2><p>{course.subtitle || 'Course summary not provided.'}</p><div className="course-catalog-meta"><span><Clock3 size={14} /> {course.duration || 'Self-paced'}</span><span><BookOpen size={14} /> {course.lessons || 0} lessons</span></div><div className="course-catalog-footer"><strong>{course.currency?.toLowerCase() === 'bdt' ? `৳${Number(course.price).toLocaleString('en-BD')}` : `$${Number(course.price).toLocaleString()}`}</strong><Link to={`/courses/${encodeURIComponent(course.slug || course.id)}`} aria-label={`View ${course.title}`}><ChevronRight size={18} /></Link></div></div>
              </motion.article>
            ))}</div>
          ) : <div className="additional-empty"><BookOpen size={30} /><h2>No courses found</h2><p>Try another topic or search phrase.</p></div>}
        </div>
      </AnimatedSection>
    </main>
  )
}

export function SuccessStoriesPage() {
  return (
    <main className="additional-page">
      <PageMeta title="Success Stories | MagnetHub" description="Learn how MagnetHub shares verified learner stories with their permission." path="/success-stories" />
      <PageHero eyebrow="Learner community" title="Real progress, shared with permission." text="Learner outcomes are personal. We share stories only when they are genuine and the learner has agreed to publish them." />
      <AnimatedSection className="additional-section">
        <div className="container">
          <div className="additional-empty" role="status">
            <CircleUserRound size={30} />
            <h2>No learner stories have been published yet</h2>
            <p>We do not invent testimonials or promise specific results. Published stories will reflect learners’ own experiences and be shared only with their consent.</p>
          </div>
        </div>
      </AnimatedSection>
      <AnimatedSection className="additional-section soft">
        <div className="container additional-cta-panel"><div><span className="additional-kicker">Build at your own pace</span><h2>Explore practical courses</h2></div><AnimatedLink className="additional-button primary" to="/courses">Choose a course <ArrowRight size={16} /></AnimatedLink></div>
      </AnimatedSection>
    </main>
  )
}

export function ContactPage({ siteSettings }) {
  const whatsappUrl = siteSettings?.whatsapp_number ? `https://wa.me/${siteSettings.whatsapp_number.replace(/\D/g, '')}` : ''
  const supportAvailable = Boolean(siteSettings?.contact_email || siteSettings?.contact_phone || whatsappUrl)
  const submitContactMessage = (event) => {
    event.preventDefault()
    if (!siteSettings?.contact_email) return

    const formData = new FormData(event.currentTarget)
    const name = String(formData.get('name') || '').trim()
    const email = String(formData.get('email') || '').trim()
    const topic = String(formData.get('topic') || 'Course information')
    const message = String(formData.get('message') || '').trim()
    const subject = encodeURIComponent(`${topic} — ${name}`)
    const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\n\n${message}`)
    window.location.href = `mailto:${encodeURIComponent(siteSettings.contact_email)}?subject=${subject}&body=${body}`
  }

  return (
    <main className="additional-page">
      <PageMeta title="Contact MagnetHub" description="Contact MagnetHub for course and payment support." path="/contact" />
      <PageHero eyebrow="Contact" title="We are ready to help." text="Reach out for course information, enrollment questions or payment support." />
      <AnimatedSection className="additional-section">
        <div className="container contact-grid">
          <div className="contact-details">
            <span className="additional-kicker">Get in touch</span><h2>Choose the support channel that suits you</h2>
            {siteSettings?.contact_email && <a href={`mailto:${siteSettings.contact_email}`}><Mail size={20} /><span><small>Email</small><b>{siteSettings.contact_email}</b></span></a>}
            {siteSettings?.contact_phone && <a href={`tel:${siteSettings.contact_phone}`}><MessageCircle size={20} /><span><small>Phone</small><b>{siteSettings.contact_phone}</b></span></a>}
            {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={20} /><span><small>WhatsApp</small><b>Open WhatsApp</b></span></a>}
            {!supportAvailable && <div className="contact-coming-soon"><Mail size={20} /><span><small>Support</small><b>Support contact details have not been published.</b></span></div>}
          </div>
          {siteSettings?.contact_email
            ? <form className="contact-form" onSubmit={submitContactMessage}>
              <h2>Send a message</h2>
              <p>Your default email app will open with your message addressed to MagnetHub. Review and send it there.</p>
              <label>Full name<input name="name" autoComplete="name" required placeholder="Your name" /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label>
              <label>How can we help?<select name="topic" defaultValue="Course information"><option>Course information</option><option>Enrollment</option><option>Payment verification</option><option>Account support</option></select></label>
              <label>Message<textarea name="message" required rows="5" placeholder="Tell us what you need..." /></label>
              <AnimatedButton className="additional-button primary" type="submit">Open email app <ArrowRight size={16} /></AnimatedButton>
            </form>
            : <div className="contact-form contact-unavailable">
              <h2>Message support</h2>
              <p>{supportAvailable
                ? 'A message form is unavailable because no support email address has been configured. Use one of the published contact channels.'
                : 'No direct contact channel is configured yet. You can still browse the course catalog and enrollment guide.'}</p>
              {!supportAvailable && <div><AnimatedLink className="additional-button primary" to="/courses">Explore courses</AnimatedLink><AnimatedLink className="additional-button outline" to="/payment-guide">Payment guide</AnimatedLink></div>}
            </div>}
        </div>
      </AnimatedSection>
    </main>
  )
}

export function PaymentGuidePage({ siteSettings }) {
  const accounts = [
    ['bKash', siteSettings?.bkash_number],
    ['Nagad', siteSettings?.nagad_number],
    ['Rocket', siteSettings?.rocket_number],
  ].filter(([, number]) => number)
  return (
    <main className="additional-page">
      <PageMeta title="Payment Guide | MagnetHub" description="Follow MagnetHub's manual payment and verification process." path="/payment-guide" />
      <PageHero eyebrow="Payment guide" title="A simple, transparent enrollment process." text="MagnetHub accepts supported manual payments. Course access begins only after an admin verifies your payment." />
      <AnimatedSection className="additional-section">
        <div className="container">
          <div className="payment-step-grid">
            {[
              [BookOpen, 'Choose a course', 'Open the course page and review its details, format and price.'],
              [WalletCards, 'Make the payment', 'Send the course fee using bKash, Nagad or Rocket.'],
              [MapPin, 'Keep the reference', 'Save the transaction ID and the phone number used for payment.'],
              [BadgeCheck, 'Submit for verification', 'Enter the payment details in the enrollment form and wait for review.'],
            ].map(([Icon, title, text], index) => <article key={title}><div><Icon size={21} /><span>0{index + 1}</span></div><h3>{title}</h3><p>{text}</p></article>)}
          </div>
          <div className="payment-account-panel"><div><span className="additional-kicker">Approved manual channels</span><h2>Payment account details</h2></div>{accounts.length ? <div className="payment-account-list">{accounts.map(([method, number]) => <div key={method}><span>{method}</span><strong>{number}</strong></div>)}</div> : <p>Official payment numbers have not been published yet.</p>}</div>
          <div className="payment-warning"><ShieldCheck size={22} /><div><h3>Verification notice</h3><p>A payment redirect or screenshot does not grant course access by itself. Only an approved admin verification activates enrollment.</p></div></div>
        </div>
      </AnimatedSection>
    </main>
  )
}

export function PrivacyPolicyPage() {
  return (
    <main className="additional-page legal-page">
      <PageMeta title="Privacy Policy | MagnetHub" description="Read how MagnetHub handles account and learning information." path="/privacy-policy" />
      <PageHero eyebrow="Legal" title="Privacy Policy" text="Last updated: December 7, 2026" />
      <AnimatedSection className="additional-section"><div className="container legal-content">
        <h2>Information we collect</h2><p>MagnetHub may collect account details, course enrollment information and payment references needed to provide learning services and verify manual payments.</p>
        <h2>How information is used</h2><p>Information is used to manage accounts, grant verified course access, respond to support requests and maintain platform security.</p>
        <h2>Payment information</h2><p>Keep sensitive financial credentials private. MagnetHub uses submitted transaction references for verification and does not need your mobile banking PIN or password.</p>
        <h2>Third-party services</h2><p>MagnetHub uses Firebase Authentication for accounts and Firebase Analytics (Google) to understand public-page usage. Analytics may process browser, device and usage information. Public-page views are recorded without query strings; account, admin and checkout pages are excluded. Course, blog, enrollment and payment data are still handled by Supabase during the migration. These providers process data according to their own terms and safeguards.</p>
        <h2>Contact</h2><p>For privacy questions, use the <Link to="/contact">contact page</Link> to reach the MagnetHub team.</p>
      </div></AnimatedSection>
    </main>
  )
}

export function TermsPage() {
  return (
    <main className="additional-page legal-page">
      <PageMeta title="Terms & Conditions | MagnetHub" description="Read the terms for using MagnetHub courses and services." path="/terms" />
      <PageHero eyebrow="Legal" title="Terms & Conditions" text="Last updated: December 7, 2026" />
      <AnimatedSection className="additional-section"><div className="container legal-content">
        <h2>Using MagnetHub</h2><p>By creating an account or using MagnetHub services, you agree to provide accurate information and use the platform responsibly.</p>
        <h2>Course access</h2><p>Access to a course is enabled after the platform confirms an approved payment or enrollment status. A payment receipt or redirect is not itself proof of course activation.</p>
        <h2>Learner conduct</h2><p>Do not share restricted course materials, attempt unauthorized account access or misuse support channels.</p>
        <h2>Payments and refunds</h2><p>Manual payment terms and refund eligibility should be confirmed with the MagnetHub team before enrollment. Payment records are reviewed only for the purpose of verifying course enrollment.</p>
        <h2>Changes to services</h2><p>MagnetHub may update course content, schedules and platform features. Material changes will be communicated through official platform channels where practical.</p>
        <h2>Contact</h2><p>Questions about these terms can be sent through the <Link to="/contact">contact page</Link>.</p>
      </div></AnimatedSection>
    </main>
  )
}

export function NotFoundPage() {
  return (
    <main className="additional-page not-found-page">
      <PageMetadata title="Page Not Found | MagnetHub" description="The requested MagnetHub page could not be found." noindex />
      <section className="container not-found-content"><span>404</span><h1>This page wandered off course.</h1><p>The link may be outdated or the page may have moved.</p><div><Link className="additional-button primary" to="/">Go home <ArrowRight size={16} /></Link><Link className="additional-button outline" to="/courses">Browse courses</Link></div></section>
    </main>
  )
}
