import { SAMPLE_COURSES } from '../data/courses'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const COURSE_FIELDS = 'id,slug,title,summary,description,topic,published,price,discounted_price,currency,image_path,level,duration_minutes,lesson_count,learning_outcomes,featured,course_format,instructor_name,instructor_bio,instructor_photo_url,instructor_skills,requirements,target_audience'
const COURSE_MODULE_FIELDS = 'id,course_id,title,description,lesson_titles,sort_order'

function toLines(value) {
  return (value || '').split('\n').map((line) => line.trim()).filter(Boolean)
}

function createSlug(title) {
  const normalizedTitle = title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course'
  return `${normalizedTitle}-${crypto.randomUUID().slice(0, 8)}`
}

function formatDuration(minutes) {
  if (!minutes) return 'Self-paced'
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return hours ? `${hours}h ${remainder ? `${remainder}m` : ''}`.trim() : `${remainder}m`
}

function normalizeCourse(course) {
  const imageUrl = course.image_path
    ? supabase.storage.from('catalog-media').getPublicUrl(course.image_path).data.publicUrl
    : ''
  return {
    ...course,
    subtitle: course.summary || course.description || '',
    price: course.price / 100,
    discountedPrice: course.discounted_price ? course.discounted_price / 100 : null,
    format: course.course_format || '',
    instructorSkills: course.instructor_skills || [],
    requirements: course.requirements || [],
    targetAudience: course.target_audience || [],
    duration: formatDuration(course.duration_minutes),
    lessons: course.lesson_count || 0,
    outcomes: course.learning_outcomes || [],
    imageUrl,
    rating: null,
    accent: 'blue',
    featured: Boolean(course.featured),
    isSample: false,
  }
}

export async function listCourses({ includeUnpublished = false } = {}) {
  if (!isSupabaseConfigured) {
    return includeUnpublished ? SAMPLE_COURSES : SAMPLE_COURSES.filter((course) => course.published !== false)
  }

  let query = supabase.from('courses').select(COURSE_FIELDS).order('created_at', { ascending: false })
  if (!includeUnpublished) query = query.eq('published', true)
  const { data, error } = await query
  if (error) throw error
  return (data || []).map(normalizeCourse)
}

export async function getCourse(id) {
  if (!isSupabaseConfigured) return SAMPLE_COURSES.find((course) => course.id === id || course.slug === id) || null

  const field = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? 'id' : 'slug'
  const { data, error } = await supabase
    .from('courses')
    .select(COURSE_FIELDS)
    .eq(field, id)
    .eq('published', true)
    .maybeSingle()
  if (error) throw error
  return data ? normalizeCourse(data) : null
}

export async function listCourseModules(courseId) {
  if (!isSupabaseConfigured) {
    const course = SAMPLE_COURSES.find((item) => item.id === courseId || item.slug === courseId)
    return course?.modules || []
  }

  const { data, error } = await supabase
    .from('course_modules')
    .select(COURSE_MODULE_FIELDS)
    .eq('course_id', courseId)
    .order('sort_order')
  if (error) throw error
  return data || []
}

export const getCourseModules = listCourseModules

export async function createCourseModule({ courseId, title, description, lessonTitles, sortOrder }) {
  const { data, error } = await supabase.from('course_modules').insert({
    course_id: courseId,
    title,
    description: description || null,
    lesson_titles: toLines(lessonTitles),
    sort_order: Number(sortOrder),
  }).select(COURSE_MODULE_FIELDS).single()
  if (error) throw error
  return data
}

export async function createCourseModules(courseId, modules) {
  const { data, error } = await supabase.from('course_modules').insert(modules.map((module, index) => ({
    course_id: courseId,
    title: module.title,
    description: module.description || null,
    lesson_titles: module.lessonTitles || module.lesson_titles || [],
    sort_order: module.sortOrder ?? module.sort_order ?? index,
  }))).select(COURSE_MODULE_FIELDS)
  if (error) throw error
  return data || []
}

export async function updateCourseModule(moduleId, { title, description, lessonTitles, sortOrder }) {
  const { data, error } = await supabase.from('course_modules').update({
    title,
    description: description || null,
    lesson_titles: toLines(lessonTitles),
    sort_order: Number(sortOrder),
    updated_at: new Date().toISOString(),
  }).eq('id', moduleId).select(COURSE_MODULE_FIELDS).single()
  if (error) throw error
  return data
}

export async function deleteCourseModule(moduleId) {
  const { error } = await supabase.from('course_modules').delete().eq('id', moduleId)
  if (error) throw error
}

export async function getCourseLessons(courseId, userId) {
  if (!isSupabaseConfigured) return []

  const { data: enrollment, error: enrollmentError } = await supabase
    .from('enrollments')
    .select('id')
    .eq('learner_id', userId)
    .eq('course_id', courseId)
    .eq('status', 'active')
    .maybeSingle()
  if (enrollmentError) throw enrollmentError
  if (!enrollment) throw new Error('You are not enrolled in this course.')

  const { data, error } = await supabase
    .from('lessons')
    .select('id,course_id,title,sort_order,content,media_path,published')
    .eq('course_id', courseId)
    .eq('published', true)
    .order('sort_order')
  if (error) throw error
  return data || []
}

export async function getLearnerCourses(userId) {
  const { data: enrollments, error: enrollmentError } = await supabase
    .from('enrollments')
    .select('course_id,created_at')
    .eq('learner_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
  if (enrollmentError) throw enrollmentError
  if (!enrollments?.length) return []

  const courseIds = enrollments.map((enrollment) => enrollment.course_id)
  const [{ data: courseData, error: courseError }, { data: progressData, error: progressError }] = await Promise.all([
    supabase.from('courses').select(COURSE_FIELDS).in('id', courseIds),
    supabase.from('lesson_progress').select('lesson_id,completed,progress,lessons(course_id)').eq('learner_id', userId),
  ])
  if (courseError) throw courseError
  if (progressError) throw progressError

  const progressByCourse = new Map()
  for (const progress of progressData || []) {
    const courseId = progress.lessons?.course_id
    if (!courseId) continue
    const stats = progressByCourse.get(courseId) || { completed: 0, total: 0 }
    stats.total += 1
    if (progress.completed) stats.completed += 1
    progressByCourse.set(courseId, stats)
  }

  const coursesById = new Map((courseData || []).map((course) => [course.id, normalizeCourse(course)]))
  return enrollments.flatMap((enrollment) => {
    const course = coursesById.get(enrollment.course_id)
    if (!course) return []
    const progress = progressByCourse.get(course.id) || { completed: 0, total: 0 }
    const totalLessons = course.lessons || progress.total
    const percent = totalLessons ? Math.round((progress.completed / totalLessons) * 100) : 0
    return [{ ...course, progress: percent, completedLessons: progress.completed }]
  })
}

export async function getLearnerEnrollmentApplications(userId) {
  const { data, error } = await supabase
    .from('course_enrollments')
    .select('id,enrollment_reference,course_id,course_title,payment_method,transaction_id,status,created_at')
    .eq('learner_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function markLessonComplete(userId, lessonId) {
  const { error } = await supabase.from('lesson_progress').upsert({
    learner_id: userId,
    lesson_id: lessonId,
    completed: true,
    progress: 100,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'learner_id,lesson_id' })
  if (error) throw error
}

export async function createCourse({
  title, topic, summary, description, learningOutcomes, price, discountedPrice,
  format, instructorName, instructorBio, instructorPhotoUrl, instructorSkills, imagePath,
  requirements, targetAudience, published, featured,
}) {
  const { data, error } = await supabase.from('courses').insert({
    slug: createSlug(title),
    title,
    topic,
    summary,
    description: description || null,
    learning_outcomes: toLines(learningOutcomes),
    price: Math.round(Number(price) * 100),
    discounted_price: discountedPrice === '' || discountedPrice == null ? null : Math.round(Number(discountedPrice) * 100),
    image_path: imagePath || null,
    currency: 'usd',
    course_format: format || null,
    instructor_name: instructorName || null,
    instructor_bio: instructorBio || null,
    instructor_photo_url: instructorPhotoUrl || null,
    instructor_skills: toLines(instructorSkills),
    requirements: toLines(requirements),
    target_audience: toLines(targetAudience),
    published,
    featured,
  }).select(COURSE_FIELDS).single()
  if (error) throw error
  return normalizeCourse(data)
}

export async function updateCourse(courseId, {
  title, topic, summary, description, learningOutcomes, price, discountedPrice,
  format, instructorName, instructorBio, instructorPhotoUrl, instructorSkills, imagePath,
  requirements, targetAudience, published, featured,
}) {
  const { data, error } = await supabase.from('courses').update({
    title,
    topic,
    summary,
    description: description || null,
    learning_outcomes: toLines(learningOutcomes),
    price: Math.round(Number(price) * 100),
    discounted_price: discountedPrice === '' || discountedPrice == null ? null : Math.round(Number(discountedPrice) * 100),
    image_path: imagePath || null,
    updated_at: new Date().toISOString(),
    course_format: format || null,
    instructor_name: instructorName || null,
    instructor_bio: instructorBio || null,
    instructor_photo_url: instructorPhotoUrl || null,
    instructor_skills: toLines(instructorSkills),
    requirements: toLines(requirements),
    target_audience: toLines(targetAudience),
    published,
    featured,
  }).eq('id', courseId).select(COURSE_FIELDS).single()
  if (error) throw error
  return normalizeCourse(data)
}

export async function setCoursePublished(courseId, published) {
  const { data, error } = await supabase
    .from('courses')
    .update({ published, updated_at: new Date().toISOString() })
    .eq('id', courseId)
    .select(COURSE_FIELDS)
    .single()
  if (error) throw error
  return normalizeCourse(data)
}

export async function createLesson({ courseId, title, content, mediaPath, sortOrder, published }) {
  const { data, error } = await supabase.from('lessons').insert({
    course_id: courseId,
    title,
    content,
    media_path: mediaPath || null,
    sort_order: Number(sortOrder),
    published,
  }).select('id,course_id,title,sort_order,content,media_path,published').single()
  if (error) throw error
  return data
}

export async function uploadLearningMedia(courseId, file) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
  const path = `${courseId}/${crypto.randomUUID()}-${safeName}`
  const { data, error } = await supabase.storage.from('learning-media').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
  })
  if (error) throw error
  return data.path
}

export async function getLearningMediaUrl(path) {
  const { data, error } = await supabase.storage.from('learning-media').createSignedUrl(path, 300)
  if (error) throw error
  return data.signedUrl
}

export async function deleteLearningMedia(path) {
  const { error } = await supabase.storage.from('learning-media').remove([path])
  if (error) throw error
}

export async function getAdminStats() {
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setUTCDate(date.getUTCDate() - (6 - index))
    return date
  })
  const [{ count: courseCount, error: courseError }, { count: enrollmentCount, error: enrollmentError }, { data: sales, error: salesError }] = await Promise.all([
    supabase.from('courses').select('id', { count: 'exact', head: true }),
    supabase.from('enrollments').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabase.rpc('admin_sales_summary'),
  ])
  if (courseError) throw courseError
  if (enrollmentError) throw enrollmentError
  if (salesError) throw salesError

  const dailySales = new Map()
  for (const date of dates) {
    dailySales.set(date.toISOString().slice(0, 10), { name: date.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }), sales: 0 })
  }
  for (const sale of sales || []) {
    const day = dailySales.get(sale.sale_day)
    if (day) day.sales = Number(sale.total_amount) / 100
  }

  return {
    courseCount: courseCount || 0,
    enrollmentCount: enrollmentCount || 0,
    revenue: (sales || []).reduce((total, sale) => total + Number(sale.total_amount), 0) / 100,
    chart: [...dailySales.values()],
  }
}
