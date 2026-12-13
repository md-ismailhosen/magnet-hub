import { supabase } from '../lib/supabase'
import {
  deletePost,
  getPublishedPosts,
  getPostById,
  updatePost,
  createPost,
  withCommunityMediaUrls,
} from './blogService'

function throwOnError(result) {
  if (result.error) throw result.error
  return result
}

function toSlug(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'article'
}

async function uploadPostMediaRow(postId, mediaPath) {
  if (!postId || !mediaPath) return
  const storageBucket = mediaPath.startsWith('community/')
    ? 'community-media'
    : mediaPath.startsWith('post-covers/')
      ? 'post-media'
      : 'catalog-media'
  const { error } = await supabase.from('post_media').upsert({
    post_id: postId,
    media_url: mediaPath,
    media_type: 'image',
    display_order: 0,
    storage_bucket: storageBucket,
  }, { onConflict: 'post_id,media_url' })
  if (error) throw new Error(`Post saved, but its featured image could not be linked: ${error.message}`)
}

export async function getAdminOverview() {
  const [students, courses, applications, orders] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'learner'),
    supabase.from('courses').select('id', { count: 'exact', head: true }),
    supabase.from('course_enrollments').select('id,status,amount,currency,created_at'),
    supabase.from('orders').select('id,status,amount,currency,created_at').in('status', ['paid', 'pending', 'failed']),
  ])
  throwOnError(students)
  throwOnError(courses)
  throwOnError(applications)
  throwOnError(orders)

  const payments = [
    ...(applications.data || []).map((item) => ({ ...item, status: item.status === 'approved' ? 'approved' : item.status })),
    ...(orders.data || []).map((item) => ({ ...item, status: item.status === 'paid' ? 'approved' : item.status === 'failed' ? 'rejected' : item.status })),
  ]
  const totalsByCurrency = {}
  for (const payment of payments) {
    if (payment.status !== 'approved') continue
    const currency = (payment.currency || 'usd').toUpperCase()
    totalsByCurrency[currency] = (totalsByCurrency[currency] || 0) + Number(payment.amount || 0)
  }

  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date()
    date.setUTCHours(0, 0, 0, 0)
    date.setUTCDate(date.getUTCDate() - (13 - index))
    return date
  })
  const currencies = Object.keys(totalsByCurrency)
  const revenueByCurrency = new Map(currencies.map((currency) => [currency, new Map(days.map((date) => [
    date.toISOString().slice(0, 10),
    { date: date.toISOString().slice(0, 10), name: date.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }), revenue: 0 },
  ]))]))
  for (const payment of payments) {
    if (payment.status !== 'approved') continue
    const currency = (payment.currency || 'usd').toUpperCase()
    const point = revenueByCurrency.get(currency)?.get(payment.created_at.slice(0, 10))
    if (point) point.revenue += Number(payment.amount || 0) / 100
  }

  return {
    studentCount: students.count || 0,
    courseCount: courses.count || 0,
    enrollmentCount: payments.length,
    pendingCount: payments.filter((payment) => payment.status === 'pending').length,
    approvedCount: payments.filter((payment) => payment.status === 'approved').length,
    rejectedCount: payments.filter((payment) => payment.status === 'rejected').length,
    revenueByCurrency: Object.entries(totalsByCurrency).map(([currency, amount]) => ({ currency, amount: amount / 100 })),
    revenueChartByCurrency: [...revenueByCurrency.entries()].map(([currency, points]) => ({ currency, data: [...points.values()] })),
    statusChart: [
      { name: 'Pending', value: payments.filter((payment) => payment.status === 'pending').length },
      { name: 'Approved', value: payments.filter((payment) => payment.status === 'approved').length },
      { name: 'Rejected', value: payments.filter((payment) => payment.status === 'rejected').length },
    ],
  }
}

export async function listAdminEnrollments() {
  const { data, error } = await supabase.from('course_enrollments')
    .select('id,enrollment_reference,full_name,whatsapp_number,email,learner_id,course_id,course_title,payment_method,transaction_id,payment_screenshot_path,status,amount,currency,admin_notes,created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function updateAdminEnrollment(id, status, adminNotes, reviewerId) {
  const { data, error } = await supabase.from('course_enrollments')
    .update({
      status,
      admin_notes: adminNotes || null,
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id,status,admin_notes')
    .single()
  if (error) throw error
  return data
}

export async function getPaymentScreenshotUrl(path) {
  const { data, error } = await supabase.storage
    .from('payment-screenshots')
    .createSignedUrl(path, 120)
  if (error) throw error
  return data.signedUrl
}

export async function listAdminStudents() {
  const { data, error } = await supabase.from('profiles')
    .select('id,display_name,email,role,account_status,created_at')
    .eq('role', 'learner')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function listStudentEnrollmentHistory(studentId) {
  const [applications, orders] = await Promise.all([
    supabase.from('course_enrollments')
      .select('enrollment_reference,course_title,status,amount,currency,created_at')
      .eq('learner_id', studentId)
      .order('created_at', { ascending: false }),
    supabase.from('orders')
      .select('id,course_id,status,amount,currency,created_at,courses(title)')
      .eq('learner_id', studentId)
      .order('created_at', { ascending: false }),
  ])
  throwOnError(applications)
  throwOnError(orders)
  return [
    ...(applications.data || []).map((item) => ({ ...item, source: 'Manual payment' })),
    ...(orders.data || []).map((item) => ({
      ...item,
      enrollment_reference: item.id,
      course_title: item.courses?.title || 'Course',
      source: 'Online payment',
    })),
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
}

export async function setStudentAccountStatus(studentId, accountStatus) {
  const { error } = await supabase.from('profiles')
    .update({ account_status: accountStatus, updated_at: new Date().toISOString() })
    .eq('id', studentId)
  if (error) throw error
}

export async function listBlogPosts() {
  const { data, error } = await supabase.from('posts')
    .select('id,title,slug,category_id,category:post_categories(name),excerpt,content,featured,status,published_at,created_at,updated_at,author_id,author_name,post_kind,link_url,link_title,link_description,link_thumbnail_url,likes_count,shares_count,media:post_media(id,media_url,media_type,display_order,storage_bucket),comments:post_comments(count)')
    .order('created_at', { ascending: false })
  if (error) throw error
  const posts = await withCommunityMediaUrls(data || [])
  return posts.map(({ comments, ...post }) => ({
    ...post,
    comments_count: Number(comments?.[0]?.count) || 0,
  }))
}

export async function listAdminBlogCategories() {
  const { data, error } = await supabase.from('post_categories')
    .select('id,name,slug,created_at')
    .order('name')
  if (error) throw error
  return data || []
}

export async function saveAdminBlogCategory({ id, name }) {
  const categoryName = String(name || '').trim()
  if (!categoryName) throw new Error('Category names cannot be empty.')
  const values = { name: categoryName, slug: toSlug(categoryName) }
  const query = id
    ? supabase.from('post_categories').update(values).eq('id', id)
    : supabase.from('post_categories').insert(values)
  const { data, error } = await query.select('id,name,slug,created_at').single()
  if (error) throw error
  return data
}

export async function deleteAdminBlogCategory(id) {
  const { error } = await supabase.from('post_categories').delete().eq('id', id)
  if (error) throw error
}

export async function listAdminBlogComments() {
  const { data, error } = await supabase.from('post_comments')
    .select('id,post_id,user_id,author_name,content,created_at,parent_comment_id')
    .order('created_at', { ascending: false })
  if (error) throw error
  const comments = data || []
  const postIds = [...new Set(comments.map(({ post_id: postId }) => postId))]
  if (!postIds.length) return []

  const { data: posts, error: postsError } = await supabase.from('posts')
    .select('id,title,slug')
    .in('id', postIds)
  if (postsError) throw postsError
  const postsById = new Map((posts || []).map((post) => [post.id, post]))
  return comments.map((comment) => ({
    ...comment,
    author_id: comment.user_id,
    body: comment.content,
    parent_id: comment.parent_comment_id,
    post: postsById.get(comment.post_id) || null,
  }))
}

export async function deleteAdminBlogComment(id) {
  const { data, error } = await supabase.from('post_comments')
    .delete()
    .eq('id', id)
    .select('id')
    .single()
  if (error) throw error
  return data
}

export async function setBlogPostPublished(id, published, publishedAt) {
  const { data, error } = await supabase.from('posts')
    .update({
      status: published ? 'published' : 'draft',
      published_at: published ? (publishedAt || new Date().toISOString()) : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id,status,published_at')
    .single()
  if (error) throw error
  return { ...data, published: data.status === 'published' }
}

export async function listPublishedBlogPosts({ all = false, userId = '' } = {}) {
  return getPublishedPosts({ all, userId })
}

export async function getPublishedBlogPost(slug) {
  return getPostById(slug)
}

export async function saveBlogPost(post) {
  const saved = post.id
    ? await updatePost(post.id, post)
    : await createPost(post)
  if (post.featuredImagePath) {
    await uploadPostMediaRow(saved.id, post.featuredImagePath)
  }
  return saved
}

export async function deleteBlogPost(id) {
  return deletePost(id)
}

export async function listAdminReviews() {
  const { data, error } = await supabase.from('course_reviews')
    .select('id,learner_id,course_id,student_name,rating,body,status,admin_notes,created_at,courses(title)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function updateAdminReview(id, status, adminNotes) {
  const { error } = await supabase.from('course_reviews')
    .update({ status, admin_notes: adminNotes || null, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function deleteAdminReview(id) {
  const { error } = await supabase.from('course_reviews').delete().eq('id', id)
  if (error) throw error
}

export const EMPTY_SITE_SETTINGS = {
  id: 'site',
  brand_name: 'MagnetHub',
  logo_path: '',
  contact_email: '',
  contact_phone: '',
  whatsapp_number: '',
  telegram_url: '',
  facebook_url: '',
  instagram_url: '',
  youtube_url: '',
  bkash_number: '01770780629',
  nagad_number: '',
  rocket_number: '01742538794',
  announcement: '',
}

export async function getSiteSettings() {
  const { data, error } = await supabase.from('site_settings').select('*').eq('id', 'site').maybeSingle()
  if (error) throw error
  return { ...EMPTY_SITE_SETTINGS, ...(data || {}) }
}

export async function saveSiteSettings(settings) {
  const { error } = await supabase.from('site_settings').upsert({
    ...settings,
    id: 'site',
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function uploadAdminImage(bucket, file, folder) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG, or WebP image.')
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Images must be 5 MB or smaller.')
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
  const path = `${folder}/${crypto.randomUUID()}-${safeName}`
  const { data, error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  })
  if (error) throw error
  return data.path
}

export async function deleteCourseRecord(id) {
  const { error } = await supabase.from('courses').delete().eq('id', id)
  if (error) throw error
}

export async function removeCatalogImage(path, bucket = 'catalog-media') {
  if (!path) return
  const { error } = await supabase.storage.from(bucket).remove([path])
  if (error) throw error
}

