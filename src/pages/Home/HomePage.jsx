import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import {
  ArrowDown, ArrowRight, BadgeCheck, BookOpen, Bot, BriefcaseBusiness,
  Check, ChevronDown, Clock3, FileText, Headphones,
  Lightbulb, LockKeyhole, Play, Rocket, Sparkles, Target, Wallet,
} from 'lucide-react'
import './HomePage.css'
import AnimatedSection from '../../components/common/AnimatedSection.jsx'
import { AnimatedLink } from '../../components/common/AnimatedControls.jsx'

const benefits = [
  { icon: Bot, title: 'AI-powered learning', text: 'Discover practical ways to use AI tools in your everyday digital work.' },
  { icon: BookOpen, title: 'Bengali-friendly education', text: 'Learn complex ideas with clear explanations made for Bengali-speaking learners.' },
  { icon: Target, title: 'Practical learning', text: 'Build skills through focused lessons and useful, real-world practice.' },
  { icon: BriefcaseBusiness, title: 'Expert guidance', text: 'Follow structured course paths and get guidance as you learn.' },
  { icon: Headphones, title: 'Direct WhatsApp support', text: 'Get in touch with the MagnetHub team when you need learner support.' },
  { icon: LockKeyhole, title: 'Transparent payment system', text: 'Submit your payment reference and wait for an admin to verify it.' },
]

const learningSteps = [
  { icon: Play, title: 'Structured lessons', text: 'Follow a clear sequence, one topic at a time.' },
  { icon: Rocket, title: 'Practical projects', text: 'Put new concepts into practice as you progress.' },
  { icon: Lightbulb, title: 'Learning resources', text: 'Use supportive resources to review important ideas.' },
  { icon: FileText, title: 'Course materials', text: 'Keep course notes and materials close at hand.' },
  { icon: Headphones, title: 'Student support', text: 'Ask the MagnetHub team when you need a hand.' },
  { icon: Clock3, title: 'Live and recorded classes', text: 'Learn from live sessions and revisit recorded lessons.' },
]

const enrollmentSteps = [
  { icon: BookOpen, title: 'Choose a course', text: 'Find the course that matches your goals.' },
  { icon: Wallet, title: 'Make a payment', text: 'Use a supported manual payment method.' },
  { icon: FileText, title: 'Submit transaction details', text: 'Send your transaction reference for review.' },
  { icon: BadgeCheck, title: 'Wait for verification', text: 'An admin verifies payment before course access is granted.' },
]

const faqs = [
  ['How do I enroll?', 'Choose a course, make your payment using a supported method, then submit your transaction details for admin verification.'],
  ['Which payment methods are supported?', 'Manual payments are available through bKash, Nagad and Rocket. Follow the payment guide for instructions.'],
  ['How is my payment verified?', 'An admin checks the transaction details you submit. A payment redirect or receipt alone does not grant course access.'],
  ['When will I get course access?', 'Access is provided after an admin has verified your payment.'],
  ['Are courses live or recorded?', 'Courses may include live classes and recorded lessons. Check the course details for its format.'],
  ['How can I contact support?', 'Use the contact section to reach the MagnetHub team. Official support links will be published there.'],
]

function catalogImageUrl(path) {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL
  if (!baseUrl || !path) return ''
  return `${baseUrl}/storage/v1/object/public/catalog-media/${path.split('/').map(encodeURIComponent).join('/')}`
}

function formatPrice(course) {
  if (course.currency?.toLowerCase() === 'bdt') return `৳${Number(course.price).toLocaleString('en-BD')}`
  return `$${Number(course.price).toFixed(2).replace(/\.00$/, '')}`
}

function VisualMark({ course, large = false }) {
  const Mark = course.accent === 'indigo' ? BriefcaseBusiness
    : course.accent === 'violet' ? Sparkles
      : course.accent === 'blue' ? Target
        : course.accent === 'pink' ? Rocket
          : course.accent === 'navy' ? BookOpen
            : Bot

  return (
    <div className={`home-course-art ${course.accent || 'blue'}${large ? ' featured-art' : ''}`} aria-hidden="true">
      <span className="home-art-orbit orbit-a" />
      <span className="home-art-orbit orbit-b" />
      <Mark />
      <span className="home-art-chip">{course.topic}</span>
    </div>
  )
}

function CoursePrice({ course }) {
  const displayCourse = course.discountedPrice
    ? { ...course, price: course.discountedPrice }
    : course
  return (
    <div className="home-price">
      {(course.discountedPrice || course.previousPrice) && <del>{formatPrice({ ...course, price: course.discountedPrice ? course.price : course.previousPrice })}</del>}
      <strong>{formatPrice(displayCourse)}</strong>
    </div>
  )
}

function HomeCourseCard({ course }) {
  const shouldReduceMotion = useReducedMotion()
  const coursePath = `/courses/${encodeURIComponent(course.slug || course.id)}`
  return (
    <motion.article
      className="home-course-card"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      whileHover={shouldReduceMotion ? undefined : { y: -4 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.3 }}
    >
      <Link to={coursePath} className="home-course-image" aria-label={`View ${course.title}`}>
        {course.imageUrl ? <img src={course.imageUrl} alt="" loading="lazy" /> : <VisualMark course={course} />}
        <span className="home-course-format">{course.format || (course.isSample ? 'Live + recorded' : 'Online course')}</span>
      </Link>
      <div className="home-course-copy">
        <span className="home-course-topic">{course.topic}</span>
        <h3><Link to={coursePath}>{course.title}</Link></h3>
        <p>{course.subtitle || course.description || 'Course summary not provided.'}</p>
        <div className="home-course-bottom">
          <CoursePrice course={course} />
          <Link className="home-course-detail" to={coursePath}>Course details <ArrowRight size={15} /></Link>
        </div>
        <Link className="home-enroll-link" to={coursePath}>Enroll now <ArrowRight size={15} /></Link>
      </div>
    </motion.article>
  )
}

function HomePage({ courses, loading, error, siteSettings, posts, postsError }) {
  const [logoAvailable, setLogoAvailable] = useState(true)
  const shouldReduceMotion = useReducedMotion()
  useEffect(() => {
    setLogoAvailable(true)
  }, [siteSettings?.logo_path])
  const featuredCourse = courses.find((course) => course.featured) || courses[0]
  const featuredCoursePath = featuredCourse ? `/courses/${encodeURIComponent(featuredCourse.slug || featuredCourse.id)}` : ''
  const visibleArticles = (posts || []).map((post) => ({
      ...post,
      category: post.category || 'Learning guide',
      summary: post.excerpt || 'Explore practical ideas and learning tips in this MagnetHub guide.',
      date: post.published_at ? new Date(post.published_at).toLocaleDateString() : '',
    }))
  const paymentAccounts = [
    ['bKash', siteSettings?.bkash_number],
    ['Nagad', siteSettings?.nagad_number],
    ['Rocket', siteSettings?.rocket_number],
  ].filter(([, number]) => number)
  const whatsappUrl = siteSettings?.whatsapp_number
    ? `https://wa.me/${siteSettings.whatsapp_number.replace(/\D/g, '')}`
    : ''

  return (
    <main className="home-page">
      {error && <div className="inline-error container" role="alert">Course catalog error: {error}</div>}

      <section className="home-hero">
        <div className="home-hero-glow" />
        <div className="container home-hero-layout">
          <motion.div
            className="home-hero-copy"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.08 }}
          >
            {logoAvailable && (
              <img
                className="home-hero-logo"
                src={siteSettings?.logo_path ? catalogImageUrl(siteSettings.logo_path) : '/images/magnethub-logo.png'}
                alt={siteSettings?.brand_name || 'MagnetHub'}
                onError={() => setLogoAvailable(false)}
              />
            )}
            {!logoAvailable && <span className="home-brand-fallback">MagnetHub</span>}
            <h1>Learn Digital Skills.<br /><span>Build Your Future.</span></h1>
            <p>Master freelancing, CPA marketing, affiliate marketing, digital marketing and AI-powered skills with practical courses designed for your success.</p>
            <div className="home-hero-actions">
              <AnimatedLink className="home-button primary" to="/catalog">Explore Courses <ArrowRight size={17} /></AnimatedLink>
              <AnimatedLink className="home-button secondary" to="/login"><Play size={15} fill="currentColor" /> Start Learning</AnimatedLink>
            </div>
            <div className="home-hero-note"><Check size={16} /> Practical learning, built around your next step</div>
          </motion.div>
          <motion.div
            className="home-hero-visual"
            aria-label="Digital learning illustration"
            initial={shouldReduceMotion ? false : { opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.6, delay: shouldReduceMotion ? 0 : 0.16 }}
          >
            <div className="home-visual-glow" />
            <div className="home-visual-orbit orbit-one" />
            <div className="home-visual-orbit orbit-two" />
            <div className="home-learning-window">
              <div className="home-window-top"><span><span className="home-live-dot" /> YOUR NEXT SKILL</span><span>LEARN · PRACTICE · GROW</span></div>
              <div className="home-window-art">
                <span className="home-art-sun" />
                <div className="home-art-columns"><i /><i /><i /><i /><i /></div>
                <div className="home-art-path"><span /><span /><span /></div>
                <Sparkles className="home-sparkle sparkle-one" />
                <Sparkles className="home-sparkle sparkle-two" />
              </div>
              <div className="home-window-foot"><div><small>BUILD SKILLS WITH PURPOSE</small><strong>Your learning journey starts here</strong></div><ArrowDown size={20} /></div>
            </div>
            <div className="home-float-card float-learning"><BookOpen /><span><b>Learn at your pace</b><small>One skill at a time</small></span></div>
            <div className="home-float-card float-growth"><Sparkles /><span><b>Put ideas to work</b><small>Practice as you learn</small></span></div>
          </motion.div>
        </div>
        <div className="announcement-bar home-hero-payment">
          <div className="container announcement-inner">
            <span>{siteSettings?.announcement || <><strong>Manual payment:</strong> bKash, Nagad & Rocket</>}</span>
            <span className="announcement-verify">Course access follows admin payment verification.</span>
            <Link to="/payment-guide">Payment guide <ArrowRight size={13} /></Link>
          </div>
        </div>
      </section>

      {featuredCourse && (
        <AnimatedSection className="home-featured section" id="featured-course">
          <div className="container">
            <div className="home-section-kicker">Start with a featured course</div>
            <div className="home-featured-card">
              <Link className="home-featured-visual" to={featuredCoursePath} aria-label={`View ${featuredCourse.title}`}>
                {featuredCourse.imageUrl ? <img src={featuredCourse.imageUrl} alt="" loading="lazy" /> : <VisualMark course={featuredCourse} large />}
                <span className="home-featured-badge">{featuredCourse.format || (featuredCourse.isSample ? 'Live + recorded' : 'Featured course')}</span>
              </Link>
              <div className="home-featured-copy">
                <span className="home-course-topic">FEATURED COURSE</span>
                <h2>{featuredCourse.title}</h2>
                <p>{featuredCourse.subtitle || featuredCourse.description}</p>
                <div className="home-featured-footer"><CoursePrice course={featuredCourse} /><div className="home-featured-actions"><Link className="home-button outline" to={featuredCoursePath}>Course details</Link><Link className="home-button primary" to={featuredCoursePath}>Enroll Now <ArrowRight size={16} /></Link></div></div>
              </div>
            </div>
          </div>
        </AnimatedSection>
      )}

      <AnimatedSection className="home-courses section" id="courses">
        <div className="container">
          <div className="home-section-heading">
            <div><span className="home-section-kicker">Explore your next step</span><h2>Courses to build real skills</h2><p>Choose a practical course and start learning with MagnetHub.</p></div>
            <Link to="/catalog" className="home-text-link">Browse all courses <ArrowRight size={16} /></Link>
          </div>
          {loading
            ? <p className="loading-state">Loading courses…</p>
            : courses.length
              ? <div className="home-course-grid">{courses.slice(0, 6).map((course) => <HomeCourseCard key={course.id} course={course} />)}</div>
              : <p className="home-empty">No published courses are available.</p>}
        </div>
      </AnimatedSection>

      <AnimatedSection className="home-benefits section" id="about">
        <div className="container">
          <div className="home-section-heading centered"><div><span className="home-section-kicker">Why choose MagnetHub</span><h2>Learn with a clearer path forward</h2><p>Practical support for your digital learning journey.</p></div></div>
          <div className="home-benefit-grid">{benefits.map(({ icon: Icon, title, text }, index) => (
            <article className="home-benefit-card" key={title}><span className="home-benefit-icon"><Icon size={21} /></span><span className="home-card-number">0{index + 1}</span><h3>{title}</h3><p>{text}</p></article>
          ))}</div>
        </div>
      </AnimatedSection>

      <AnimatedSection className="home-learning section" id="learning">
        <div className="container home-learning-layout">
          <div className="home-learning-intro"><span className="home-section-kicker">What you will learn with</span><h2>More than lessons.<br /><span>A way to grow.</span></h2><p>Build your skills with useful materials, hands-on practice and support throughout the learning experience.</p><Link className="home-text-link" to="/catalog">Find your course <ArrowRight size={16} /></Link></div>
          <div className="home-learning-grid">{learningSteps.map(({ icon: Icon, title, text }) => (
            <article className="home-learning-item" key={title}><span><Icon size={19} /></span><div><h3>{title}</h3><p>{text}</p></div></article>
          ))}</div>
        </div>
      </AnimatedSection>

      <AnimatedSection className="home-enrollment section" id="enrollment">
        <div className="container">
          <div className="home-section-heading centered"><div><span className="home-section-kicker">A simple, transparent process</span><h2>How enrollment works</h2><p>Payment is confirmed by an admin before course access is enabled.</p></div></div>
          <div className="home-steps">{enrollmentSteps.map(({ icon: Icon, title, text }, index) => (
            <article className="home-step" key={title}><div className="home-step-icon"><Icon size={21} /><span>0{index + 1}</span></div><h3>{title}</h3><p>{text}</p></article>
          ))}</div>
          <div className="home-payment-guide"><Wallet size={19} /><p><strong>Manual payment available</strong><span>Pay through bKash, Nagad or Rocket, then submit your transaction details.</span>{paymentAccounts.map(([method, number]) => <span className="home-payment-number" key={method}><b>{method}:</b> {number}</span>)}</p><a href="#faq">Payment guide <ArrowRight size={15} /></a></div>
        </div>
      </AnimatedSection>

      <AnimatedSection className="home-faq section" id="faq">
        <div className="container home-faq-layout">
          <div><span className="home-section-kicker">Good to know</span><h2>Frequently asked questions</h2><p>Need help with enrollment or payments? Start here.</p><a className="home-text-link" href="#contact">Contact support <ArrowRight size={16} /></a></div>
          <div className="home-faq-list">{faqs.map(([question, answer]) => (
            <details key={question}><summary>{question}<ChevronDown size={18} /></summary><p>{answer}</p></details>
          ))}</div>
        </div>
      </AnimatedSection>

      {(visibleArticles.length > 0 || postsError) && <AnimatedSection className="home-blog section" id="blog">
        <div className="container">
          <div className="home-section-heading"><div><span className="home-section-kicker">Ideas for your next step</span><h2>Latest learning guides</h2></div><Link to="/blog" className="home-text-link">View all articles <ArrowRight size={16} /></Link></div>
          {postsError && <p className="inline-error" role="alert">Article loading error: {postsError}</p>}
          <div className="home-blog-grid">{visibleArticles.map((article, index) => (
            <article className="home-blog-card" key={article.title}>
              {article.featured_image_path
                ? <img className="home-blog-art-image" src={article.featured_image_url || catalogImageUrl(article.featured_image_path)} alt="" />
                : <div className={`home-blog-art blog-art-${(index % 3) + 1}`} aria-hidden="true"><span>{String(index + 1).padStart(2, '0')}</span><BookOpen /></div>}
              <div className="home-blog-copy"><span className="home-blog-category">{article.category}</span><h3>{article.title}</h3><p>{article.summary}</p><time>{article.date}</time>{article.slug && <Link to={`/blog/${encodeURIComponent(article.slug)}`}>Read article <ArrowRight size={15} /></Link>}</div>
            </article>
          ))}</div>
        </div>
      </AnimatedSection>}

      <AnimatedSection className="home-final-cta">
        <div className="container home-final-cta-inner"><div><span className="home-section-kicker">Your next step starts here</span><h2>Ready to build your future?</h2><p>Explore practical courses and start learning today.</p></div><AnimatedLink to="/catalog" className="home-button light">Explore courses <ArrowRight size={17} /></AnimatedLink></div>
      </AnimatedSection>

      <section className="home-contact-anchor" id="contact"><div className="container"><strong>Contact {siteSettings?.brand_name || 'MagnetHub'}</strong>
        <span>{[siteSettings?.contact_email, siteSettings?.contact_phone].filter(Boolean).join(' · ') || 'Support contact details are not configured.'}</span>
        <div className="home-settings-links">
          {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer">WhatsApp support</a>}
          {siteSettings?.telegram_url && <a href={siteSettings.telegram_url} target="_blank" rel="noreferrer">Telegram</a>}
          {siteSettings?.facebook_url && <a href={siteSettings.facebook_url} target="_blank" rel="noreferrer">Facebook</a>}
          {siteSettings?.instagram_url && <a href={siteSettings.instagram_url} target="_blank" rel="noreferrer">Instagram</a>}
          {siteSettings?.youtube_url && <a href={siteSettings.youtube_url} target="_blank" rel="noreferrer">YouTube</a>}
          <a href="#enrollment">Read the payment guide <ArrowRight size={14} /></a>
        </div>
      </div></section>
    </main>
  )
}

export default HomePage
