import { supabase, supabaseAnonKey, supabaseConfigurationError, supabaseUrl } from '../lib/supabase'
import { blogHtmlToText, sanitizeBlogHtml } from '../utils/blogContent'

const COMMUNITY_POST_FIELDS = 'id,title,slug,category_id,category:post_categories(name),excerpt,content,featured,status,published_at,created_at,updated_at,author_id,author_name,author_avatar_url,post_kind,link_url,link_title,link_description,link_thumbnail_url,media:post_media(id,media_url,media_type,display_order,storage_bucket)'
const COMMUNITY_POST_INTERACTION_FIELDS = 'likes_count,shares_count,comments:post_comments(count)'
const COMMUNITY_COMMENT_FIELDS = 'id,post_id,user_id,author_name,author_avatar_url,parent_comment_id,content,created_at,updated_at,likes:post_comment_likes(count)'
const BLOG_MEDIA_BUCKET = 'blog-media'
const LEGACY_COMMUNITY_MEDIA_BUCKET = 'community-media'
const COMMUNITY_MEDIA_BUCKETS = new Set([BLOG_MEDIA_BUCKET, LEGACY_COMMUNITY_MEDIA_BUCKET])
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const VIDEO_TYPES = ['video/mp4', 'video/webm']
const MAX_MEDIA_SIZE = 10 * 1024 * 1024
const FILE_TYPES_BY_EXTENSION = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
}

function requireClient() {
  if (!supabase) throw new Error(supabaseConfigurationError)
  return supabase
}

export function validateCommunityMediaFile(file) {
  if (!file) throw new Error('Choose a file to attach.')
  const type = getCommunityMediaType(file)
  if (file.size > MAX_MEDIA_SIZE) throw new Error('Attachments must be 10 MB or smaller.')
  return IMAGE_TYPES.includes(type) ? 'image' : 'video'
}

export function getCommunityMediaType(file) {
  const extension = file?.name?.split('.').pop()?.toLocaleLowerCase()
  const declaredType = file?.type
  const type = [...IMAGE_TYPES, ...VIDEO_TYPES].includes(declaredType)
    ? declaredType
    : FILE_TYPES_BY_EXTENSION[extension]
  if (![...IMAGE_TYPES, ...VIDEO_TYPES].includes(type)) {
    throw new Error('Choose a JPG, JPEG, PNG, WebP, MP4, or WebM file.')
  }
  return IMAGE_TYPES.includes(type) ? 'image' : 'video'
}

function slugify(value) {
  return value
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export async function listBlogCategories() {
  const { data, error } = await requireClient()
    .from('post_categories')
    .select('name')
    .order('name')
  if (error) throw error
  return data || []
}

export async function withCommunityMediaUrls(posts) {
  const client = requireClient()
  const mediaByBucket = new Map()
  for (const media of (posts || []).flatMap((post) => post.media || [])) {
    if (!mediaByBucket.has(media.storage_bucket)) mediaByBucket.set(media.storage_bucket, new Set())
    mediaByBucket.get(media.storage_bucket).add(media.media_url)
  }
  const resolvedUrls = new Map()
  for (const [bucket, uniquePaths] of mediaByBucket) {
    const paths = [...uniquePaths]
    if (bucket === 'catalog-media') {
      for (const path of paths) {
        const { data, error } = client.storage.from(bucket).getPublicUrl(path)
        if (error) throw error
        resolvedUrls.set(`${bucket}:${path}`, data.publicUrl)
      }
      continue
    }
    for (let offset = 0; offset < paths.length; offset += 100) {
      const { data, error } = await client.storage.from(bucket).createSignedUrls(paths.slice(offset, offset + 100), 3600)
      if (error) throw error
      for (const item of data || []) {
        if (item.error || !item.path || !item.signedUrl) {
          throw new Error(item.error || 'Unable to create a temporary URL for a post attachment.')
        }
        resolvedUrls.set(`${bucket}:${item.path}`, item.signedUrl)
      }
    }
  }
  return (posts || []).map((post) => {
    const media = [...(post.media || [])].sort((first, second) => first.display_order - second.display_order)
    const images = media.filter((item) => item.media_type === 'image')
    const video = media.find((item) => item.media_type === 'video')
    const imageUrls = images.map((item) => resolvedUrls.get(`${item.storage_bucket}:${item.media_url}`) || '')
    return {
      ...post,
      category: post.category?.name || post.category || 'Learning',
      body: post.content ?? post.body ?? '',
      published: post.status ? post.status === 'published' : Boolean(post.published),
      featured_image_path: images[0]?.media_url || null,
      featured_image_url: imageUrls[0] || '',
      image_paths: images.map((item) => item.media_url),
      image_urls: imageUrls,
      video_path: video?.media_url || null,
      video_url: video ? resolvedUrls.get(`${video.storage_bucket}:${video.media_url}`) || '' : '',
    }
  })
}

export async function removeCommunityMedia(paths, userId = '', bucket = BLOG_MEDIA_BUCKET) {
  if (!COMMUNITY_MEDIA_BUCKETS.has(bucket)) throw new Error('Unsupported community media bucket.')
  const mediaPaths = [...new Set((paths || []).flatMap((path) => Array.isArray(path) ? path : [path])
    .filter((path) => path?.startsWith('community/')))]
  if (!mediaPaths.length) return
  if (userId && mediaPaths.some((path) => !path.startsWith(`community/${userId}/`))) {
    throw new Error('You can only remove your own community attachments.')
  }
  const { error } = await requireClient().storage.from(bucket).remove(mediaPaths)
  if (error) throw error
}

export async function listMyCommunityPosts(userId) {
  const { data, error } = await requireClient()
    .from('posts')
    .select(`${COMMUNITY_POST_FIELDS},${COMMUNITY_POST_INTERACTION_FIELDS}`)
    .eq('author_id', userId)
    .eq('post_kind', 'community')
    .order('created_at', { ascending: false })
  if (error) throw error
  const posts = await withCommunityMediaUrls(data || [])
  return withCommunityPostLikes(posts, userId)
}

export async function listSavedBlogPostIds(userId) {
  const { data, error } = await requireClient()
    .from('saved_posts')
    .select('post_id')
    .eq('user_id', userId)
  if (error) throw error
  return (data || []).map((item) => item.post_id)
}

export async function saveCommunityPost({
  id,
  title,
  body,
  category,
  published,
  publishedAt,
  mediaFiles = [],
  imagePaths = [],
  videoPath = '',
  previousMediaPaths = [],
  linkUrl,
  linkTitle,
  linkDescription,
  linkThumbnailUrl,
  onProgress,
}, user) {
  if (!user?.id) throw new Error('Sign in to create a post.')

  const client = requireClient()
  const now = new Date().toISOString()
  const content = sanitizeBlogHtml(body.trim())
  const plainContent = blogHtmlToText(content)
  if (!plainContent || plainContent.length > 10000) {
    throw new Error('Post content must contain between 1 and 10,000 characters.')
  }
  if (content.length > 60000) throw new Error('Rich text formatting is too large to save. Simplify the formatting and try again.')
  const postTitle = title.trim() || plainContent.slice(0, 140) || 'Community post'
  if (postTitle.length > 140) throw new Error('Post titles must be 140 characters or fewer.')
  let authorAvatarUrl = null
  if (user.avatarUrl?.trim()) {
    try {
      const avatar = new URL(user.avatarUrl.trim())
      if (avatar.protocol !== 'http:' && avatar.protocol !== 'https:') throw new Error()
      authorAvatarUrl = avatar.href
    } catch {
      throw new Error('Your profile image must use http:// or https://.')
    }
  }
  const slug = `${slugify(postTitle) || 'community-post'}-${crypto.randomUUID().slice(0, 8)}`
  const normalizedLink = linkUrl?.trim() || null
  const normalizeHttpUrl = (value) => {
    if (!value?.trim()) return null
    try {
      const url = new URL(value.trim())
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
    } catch {
      return null
    }
  }
  const safeLink = normalizeHttpUrl(normalizedLink)
  const safeThumbnail = normalizeHttpUrl(linkThumbnailUrl)
  if (normalizedLink && !safeLink) throw new Error('Links must start with http:// or https://.')
  if (linkThumbnailUrl?.trim() && !safeThumbnail) throw new Error('Link thumbnails must use http:// or https://.')
  const { data: categoryRow, error: categoryError } = await client.from('post_categories')
    .select('id')
    .eq('name', category)
    .single()
  if (categoryError) throw categoryError
  let existingMedia = []
  if (id) {
    const { data, error } = await client.from('post_media')
      .select('id,media_url,media_type,display_order,storage_bucket')
      .eq('post_id', id)
    if (error) throw error
    existingMedia = data || []
  }
  const existingBucketByPath = new Map(existingMedia.map(({ media_url: path, storage_bucket: bucket }) => [path, bucket]))
  if ((imagePaths || []).length + mediaFiles.filter(({ file }) => validateCommunityMediaFile(file) === 'image').length > 8) {
    throw new Error('A post can include up to 8 images.')
  }
  if (mediaFiles.filter(({ file }) => validateCommunityMediaFile(file) === 'video').length > 1) {
    throw new Error('A post can include one video.')
  }
  if ([...imagePaths, videoPath].filter(Boolean).some((path) => !path.startsWith(`community/${user.id}/`))) {
    throw new Error('You can only keep attachments uploaded to your account.')
  }
  if (linkTitle?.trim().length > 200) throw new Error('Link titles must be 200 characters or fewer.')
  if (linkDescription?.trim().length > 500) throw new Error('Link descriptions must be 500 characters or fewer.')

  const validMediaFiles = mediaFiles.map(({ file, type }) => {
    const actualType = validateCommunityMediaFile(file)
    if (type && type !== actualType) throw new Error('A selected attachment changed type. Choose it again.')
    return { file, type: actualType }
  })
  const totalBytes = validMediaFiles.reduce((sum, item) => sum + item.file.size, 0)
  const uploadedPaths = []
  let completedBytes = 0
  try {
    for (let index = 0; index < validMediaFiles.length; index += 1) {
      const { file } = validMediaFiles[index]
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
      const path = `community/${user.id}/${crypto.randomUUID()}-${safeName}`
      uploadedPaths.push(path)
      await uploadCommunityMedia(path, file, (loaded) => {
        const percent = totalBytes ? Math.round(((completedBytes + loaded) / totalBytes) * 100) : 100
        onProgress?.({ percent, completedFiles: index, totalFiles: validMediaFiles.length })
      })
      completedBytes += file.size
      onProgress?.({
        percent: totalBytes ? Math.round((completedBytes / totalBytes) * 100) : 100,
        completedFiles: index + 1,
        totalFiles: validMediaFiles.length,
      })
    }
  } catch (uploadError) {
    if (uploadedPaths.length) {
      try {
        await removeCommunityMedia(uploadedPaths, user.id)
      } catch (cleanupError) {
        throw new Error(`${uploadError.message} Uploaded media cleanup failed: ${cleanupError.message}`)
      }
    }
    throw uploadError
  }
  const uploadedImages = validMediaFiles
    .map((item, index) => item.type === 'image' ? uploadedPaths[index] : null)
    .filter(Boolean)
  const uploadedVideo = validMediaFiles
    .map((item, index) => item.type === 'video' ? uploadedPaths[index] : null)
    .find(Boolean)
  const savedImages = [...imagePaths, ...uploadedImages]
  const savedVideo = uploadedVideo || videoPath || ''
  const retainedPaths = new Set([...savedImages, savedVideo].filter(Boolean))
  const values = {
    title: postTitle,
    category_id: categoryRow.id,
    excerpt: plainContent.slice(0, 240),
    content,
    link_url: safeLink,
    link_title: linkTitle?.trim() || null,
    link_description: linkDescription?.trim() || null,
    link_thumbnail_url: safeThumbnail,
    author_id: user.id,
    author_name: user.displayName,
    author_avatar_url: authorAvatarUrl,
    post_kind: 'community',
    featured: false,
    status: published ? 'published' : 'draft',
    published_at: published ? (publishedAt || now) : null,
    updated_at: now,
  }

  const query = id
    ? client.from('posts').update(values).eq('id', id).eq('author_id', user.id).eq('post_kind', 'community')
    : client.from('posts').insert({ ...values, slug })
  const { data, error } = await query.select('id').single()
  if (error) {
    if (uploadedPaths.length) {
      try {
        await removeCommunityMedia(uploadedPaths, user.id)
      } catch (cleanupError) {
        throw new Error(`${error.message} Attached media cleanup failed: ${cleanupError.message}`)
      }
    }
    throw error
  }

  const postId = data.id
  const bucketForPath = (path) => existingBucketByPath.get(path) || BLOG_MEDIA_BUCKET
  const mediaRows = [
    ...savedImages.map((path, index) => ({
      post_id: postId,
      media_url: path,
      media_type: 'image',
      display_order: index,
      storage_bucket: bucketForPath(path),
    })),
    ...(savedVideo ? [{
      post_id: postId,
      media_url: savedVideo,
      media_type: 'video',
      display_order: savedImages.length,
      storage_bucket: bucketForPath(savedVideo),
    }] : []),
  ]
  if (mediaRows.length) {
    const { error: mediaError } = await client.from('post_media')
      .upsert(mediaRows, { onConflict: 'post_id,media_url' })
    if (mediaError) {
      const cleanupErrors = []
      if (!id) {
        const { data: removedPost, error: rollbackError } = await client.from('posts')
          .delete()
          .eq('id', postId)
          .eq('author_id', user.id)
          .eq('post_kind', 'community')
          .select('id')
        if (rollbackError) cleanupErrors.push(`Created post cleanup failed: ${rollbackError.message}`)
        else if (!removedPost?.length) cleanupErrors.push('Created post cleanup did not remove the incomplete post.')
      }
      if (uploadedPaths.length) {
        try {
          await removeCommunityMedia(uploadedPaths, user.id)
        } catch (cleanupError) {
          cleanupErrors.push(`Uploaded media cleanup failed: ${cleanupError.message}`)
        }
      }
      throw new Error([mediaError.message, ...cleanupErrors].join(' '))
    }
  }

  const oldPathsByBucket = new Map()
  const rememberObsoletePath = (path, bucket) => {
    if (!path || retainedPaths.has(path) || !COMMUNITY_MEDIA_BUCKETS.has(bucket)) return
    if (!oldPathsByBucket.has(bucket)) oldPathsByBucket.set(bucket, new Set())
    oldPathsByBucket.get(bucket).add(path)
  }
  for (const media of existingMedia) {
    rememberObsoletePath(media.media_url, media.storage_bucket)
  }
  for (const path of previousMediaPaths) {
    rememberObsoletePath(path, existingBucketByPath.get(path) || LEGACY_COMMUNITY_MEDIA_BUCKET)
  }
  const obsoleteMedia = existingMedia.filter((item) => !retainedPaths.has(item.media_url))
  if (obsoleteMedia.length) {
    const { error: removeError } = await client.from('post_media')
      .delete()
      .in('id', obsoleteMedia.map((item) => item.id))
    if (removeError) throw new Error(`Post saved, but previous media references could not be removed: ${removeError.message}`)
  }

  if (oldPathsByBucket.size) {
    try {
      for (const [bucket, paths] of oldPathsByBucket) {
        await removeCommunityMedia([...paths], user.id, bucket)
      }
    } catch (cleanupError) {
      const { data: savedPost, error: reloadError } = await client.from('posts')
        .select(COMMUNITY_POST_FIELDS)
        .eq('id', postId)
        .single()
      if (reloadError) throw reloadError
      return { ...savedPost, cleanupError: cleanupError.message }
    }
  }
  const { data: savedPost, error: reloadError } = await client.from('posts')
    .select(COMMUNITY_POST_FIELDS)
    .eq('id', postId)
    .single()
  if (reloadError) throw reloadError
  return savedPost
}

export async function deleteCommunityPost(postId, userId) {
  const client = requireClient()
  const { data: post, error: loadError } = await client
    .from('posts')
    .select('post_media(media_url,storage_bucket)')
    .eq('id', postId)
    .eq('author_id', userId)
    .eq('post_kind', 'community')
    .single()
  if (loadError) throw loadError

  const { error } = await client
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', userId)
    .eq('post_kind', 'community')
  if (error) throw error

  const mediaPathsByBucket = new Map()
  for (const media of post.post_media || []) {
    if (!COMMUNITY_MEDIA_BUCKETS.has(media.storage_bucket)) continue
    if (!mediaPathsByBucket.has(media.storage_bucket)) mediaPathsByBucket.set(media.storage_bucket, [])
    mediaPathsByBucket.get(media.storage_bucket).push(media.media_url)
  }
  try {
    for (const [bucket, paths] of mediaPathsByBucket) {
      await removeCommunityMedia(paths, userId, bucket)
    }
  } catch (cleanupError) {
    throw new Error(`Post deleted, but attached media cleanup failed: ${cleanupError.message}`)
  }
}

export async function setBlogPostSaved(postId, userId, saved) {
  const client = requireClient()
  const query = saved
    ? client.from('saved_posts').insert({ post_id: postId, user_id: userId })
    : client.from('saved_posts').delete().eq('post_id', postId).eq('user_id', userId)
  const { error } = await query
  if (error) throw error
}

export async function withCommunityPostLikes(posts, userId) {
  const postIds = (posts || []).map(({ id }) => id)
  let likedIds = new Set()
  if (userId && postIds.length) {
    const { data, error } = await requireClient().from('post_likes')
      .select('post_id')
      .eq('user_id', userId)
      .in('post_id', postIds)
    if (error) throw error
    likedIds = new Set((data || []).map(({ post_id: postId }) => postId))
  }
  return (posts || []).map(({ comments, ...post }) => ({
    ...post,
    comments_count: Number(comments?.[0]?.count) || 0,
    liked: likedIds.has(post.id),
  }))
}

export async function setCommunityPostLiked(postId, userId, liked) {
  if (!userId) throw new Error('Sign in to like posts.')
  const client = requireClient()
  const query = liked
    ? client.from('post_likes')
      .upsert({ post_id: postId, user_id: userId }, { onConflict: 'post_id,user_id', ignoreDuplicates: true })
      .select('post_id')
    : client.from('post_likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId)
      .select('post_id')
  const { data, error } = await query
  if (error) throw error
  return Boolean(data?.length)
}

export async function recordCommunityPostShare(postId, userId) {
  if (!userId) return false
  const { data, error } = await requireClient().from('post_shares')
    .upsert({ post_id: postId, user_id: userId }, { onConflict: 'post_id,user_id', ignoreDuplicates: true })
    .select('post_id')
  if (error) throw error
  return Boolean(data?.length)
}

function formatCommunityComment(comment, likedIds = new Set()) {
  return {
    ...comment,
    author_id: comment.user_id,
    body: comment.content,
    parent_id: comment.parent_comment_id,
    likes_count: Number(comment.likes?.[0]?.count) || 0,
    liked: likedIds.has(comment.id),
    replies: [],
  }
}

export async function listCommunityPostComments(postId, userId, { offset = 0, limit = 10 } = {}) {
  const client = requireClient()
  const [rootResult, countResult] = await Promise.all([
    client.from('post_comments')
      .select(COMMUNITY_COMMENT_FIELDS, { count: 'exact' })
      .eq('post_id', postId)
      .is('parent_comment_id', null)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1),
    client.from('post_comments')
      .select('id', { count: 'exact', head: true })
      .eq('post_id', postId),
  ])
  if (rootResult.error) throw rootResult.error
  if (countResult.error) throw countResult.error

  const roots = rootResult.data || []
  const allComments = [...roots]
  let parentIds = roots.map(({ id }) => id)
  while (parentIds.length) {
    const children = []
    for (let offsetIndex = 0; offsetIndex < parentIds.length; offsetIndex += 100) {
      const { data, error } = await client.from('post_comments')
        .select(COMMUNITY_COMMENT_FIELDS)
        .eq('post_id', postId)
        .in('parent_comment_id', parentIds.slice(offsetIndex, offsetIndex + 100))
        .order('created_at', { ascending: true })
      if (error) throw error
      children.push(...(data || []))
    }
    allComments.push(...children)
    parentIds = children.map(({ id }) => id)
  }

  const commentIds = allComments.map(({ id }) => id)
  let likedIds = new Set()
  if (userId && commentIds.length) {
    const { data, error } = await client.from('post_comment_likes')
      .select('comment_id')
      .eq('user_id', userId)
      .in('comment_id', commentIds)
    if (error) throw error
    likedIds = new Set((data || []).map(({ comment_id: commentId }) => commentId))
  }

  const commentMap = new Map(allComments.map((comment) => [comment.id, formatCommunityComment(comment, likedIds)]))
  const threads = []
  for (const comment of allComments) {
    const formatted = commentMap.get(comment.id)
    const parent = comment.parent_comment_id ? commentMap.get(comment.parent_comment_id) : null
    if (parent) parent.replies.push(formatted)
    else threads.push(formatted)
  }
  const rootCount = rootResult.count || 0
  return {
    comments: threads,
    totalCount: countResult.count || 0,
    nextOffset: offset + roots.length,
    hasMore: offset + roots.length < rootCount,
  }
}

export async function createCommunityPostComment({ postId, parentId = null, body, authorName, authorAvatarUrl }, userId) {
  if (!userId) throw new Error('Sign in to comment.')
  const text = String(body || '').trim()
  const name = String(authorName || '').trim().slice(0, 100)
  if (!text || text.length > 2000) throw new Error('Comments must contain between 1 and 2,000 characters.')
  if (!name) throw new Error('Your display name must contain at least one character.')

  let avatarUrl = null
  if (authorAvatarUrl?.trim()) {
    try {
      const parsed = new URL(authorAvatarUrl.trim())
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error()
      avatarUrl = parsed.href
    } catch {
      throw new Error('Your profile image must use http:// or https://.')
    }
  }

  const { data, error } = await requireClient().from('post_comments')
    .insert({
      post_id: postId,
      parent_comment_id: parentId,
      user_id: userId,
      author_name: name,
      author_avatar_url: avatarUrl,
      content: text,
    })
    .select(COMMUNITY_COMMENT_FIELDS)
    .single()
  if (error) throw error
  return formatCommunityComment(data)
}

export async function updateCommunityPostComment(commentId, userId, body) {
  const text = String(body || '').trim()
  if (!text || text.length > 2000) throw new Error('Comments must contain between 1 and 2,000 characters.')
  const { data, error } = await requireClient().from('post_comments')
    .update({ content: text })
    .eq('id', commentId)
    .eq('user_id', userId)
    .select(COMMUNITY_COMMENT_FIELDS)
    .single()
  if (error) throw error
  return formatCommunityComment(data)
}

export async function deleteCommunityPostComment(commentId, userId) {
  const { data, error } = await requireClient().from('post_comments')
    .delete()
    .eq('id', commentId)
    .eq('user_id', userId)
    .select('id')
    .single()
  if (error) throw error
  return data
}

export async function setCommunityCommentLiked(commentId, userId, liked) {
  if (!userId) throw new Error('Sign in to like comments.')
  const query = liked
    ? requireClient().from('post_comment_likes').insert({ comment_id: commentId, user_id: userId })
    : requireClient().from('post_comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId)
  const { error } = await query
  if (error) throw error
}

async function uploadCommunityMedia(path, file, onProgress) {
  const client = requireClient()
  const { data, error } = await client.auth.getSession()
  if (error) throw error
  if (!data.session?.access_token) throw new Error('Sign in again before uploading attachments.')

  if (!supabaseUrl || !supabaseAnonKey) throw new Error(supabaseConfigurationError)
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  const extension = file.name?.split('.').pop()?.toLocaleLowerCase()
  const contentType = [...IMAGE_TYPES, ...VIDEO_TYPES].includes(file.type)
    ? file.type
    : FILE_TYPES_BY_EXTENSION[extension] || 'application/octet-stream'

  await new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.timeout = 120000
    request.open('POST', `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${BLOG_MEDIA_BUCKET}/${encodedPath}`)
    request.setRequestHeader('Authorization', `Bearer ${data.session.access_token}`)
    request.setRequestHeader('apikey', supabaseAnonKey)
    request.setRequestHeader('cache-control', 'max-age=3600')
    request.setRequestHeader('content-type', contentType)
    request.setRequestHeader('x-upsert', 'false')
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded)
    }
    request.onerror = () => reject(new Error('Network error while uploading an attachment.'))
    request.ontimeout = () => reject(new Error('Attachment upload timed out. Try again with a smaller file or a faster connection.'))
    request.onabort = () => reject(new Error('Attachment upload was cancelled.'))
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve()
        return
      }
      let message = `Attachment upload failed (${request.status}).`
      try {
        const result = JSON.parse(request.responseText)
        message = result.message || result.error || message
      } catch {
        message = request.responseText || message
      }
      reject(new Error(message))
    }
    request.send(file)
  })
}

function normalizePostPayload(post = {}) {
  const body = post.content ?? post.body ?? ''
  const content = sanitizeBlogHtml(String(body).trim())
  const plainContent = blogHtmlToText(content)
  const title = String(post.title ?? '').trim() || plainContent.slice(0, 140) || 'Untitled post'
  const status = post.status
    ? String(post.status).toLowerCase()
    : (post.published === undefined ? 'draft' : (post.published ? 'published' : 'draft'))

  return {
    title,
    slug: post.slug ? slugify(post.slug) : slugify(title),
    excerpt: post.excerpt === null || post.excerpt === undefined
      ? (plainContent.slice(0, 240) || null)
      : String(post.excerpt).trim() || null,
    content,
    category: String(post.category ?? post.category_name ?? 'Learning').trim() || 'Learning',
    category_id: post.category_id || null,
    featured: Boolean(post.featured),
    status: status === 'published' ? 'published' : 'draft',
    published_at: status === 'published'
      ? (post.publishedAt || post.published_at || new Date().toISOString())
      : null,
    post_kind: post.post_kind || post.postKind || 'article',
  }
}

async function resolvePostCategory(client, payload) {
  if (payload.category_id) return payload.category_id
  const { data, error } = await client.from('post_categories')
    .upsert({ name: payload.category, slug: slugify(payload.category) || 'learning' }, { onConflict: 'name' })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

async function formatPostResult(post) {
  if (!post) return null
  const formatted = await withCommunityMediaUrls([post])
  return formatted[0]
}

export async function getPublishedPosts({ all = true, userId = '' } = {}) {
  const client = requireClient()
  let query = client.from('posts')
    .select(`${COMMUNITY_POST_FIELDS},${COMMUNITY_POST_INTERACTION_FIELDS}`)
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('published_at', { ascending: false })
  if (!all) query = query.limit(6)
  const { data, error } = await query
  if (error) throw error
  const posts = await withCommunityMediaUrls(data || [])
  return withCommunityPostLikes(posts, userId)
}

export async function getPostById(id) {
  if (!id) throw new Error('Post id or slug is required.')
  const client = requireClient()
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  const column = uuidPattern.test(id) ? 'id' : 'slug'
  let { data, error } = await client.from('posts')
      .select(`${COMMUNITY_POST_FIELDS},${COMMUNITY_POST_INTERACTION_FIELDS}`)
      .eq(column, id)
      .maybeSingle()
  if (error) throw error
  return formatPostResult(data)
}

export async function createPost(post = {}, user = null) {
  const client = requireClient()
  const payload = normalizePostPayload(post)
  if (!payload.title || payload.title.length > 140) throw new Error('Post titles must contain between 1 and 140 characters.')
  if (!payload.content || payload.content.length > 60000) throw new Error('Post content must contain between 1 and 60,000 characters.')

  if (payload.post_kind === 'community') {
    return saveCommunityPost({
      ...post,
      title: payload.title,
      body: payload.content,
      category: payload.category,
      published: payload.status === 'published',
      publishedAt: payload.published_at,
    }, user)
  }

  const categoryId = await resolvePostCategory(client, payload)
  let authorId = post.author_id || null
  let authorName = post.author_name || null
  let authorAvatarUrl = post.author_avatar_url || null
  if (user?.id) {
    authorId = user.id
    authorName = user.displayName || user.display_name || authorName
    authorAvatarUrl = user.avatarUrl || user.avatar_url || authorAvatarUrl
  }
  if (!authorId) {
    const { data: sessionData, error: sessionError } = await client.auth.getSession()
    if (!sessionError && sessionData?.session?.user) {
      authorId = sessionData.session.user.id
      authorName = authorName || sessionData.session.user.user_metadata?.display_name || null
    }
  }

  const slugBase = payload.slug || slugify(payload.title) || 'post'
  let slug = slugBase
  if (!post.slug) {
    const randomId = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Date.now().toString(36)
    slug = `${slugBase}-${randomId}`
  }

  const values = {
    title: payload.title,
    slug,
    category_id: categoryId,
    excerpt: payload.excerpt,
    content: payload.content,
    featured: payload.featured,
    status: payload.status,
    published_at: payload.published_at,
    post_kind: payload.post_kind,
    author_id: authorId,
    author_name: authorName,
    author_avatar_url: authorAvatarUrl,
    updated_at: new Date().toISOString(),
  }

  let query = client.from('posts').insert(values)
  const { data, error } = await query.select(COMMUNITY_POST_FIELDS).single()
  if (error) throw error
  return formatPostResult(data)
}

export async function updatePost(id, post = {}) {
  if (!id) throw new Error('Post id is required.')
  const client = requireClient()
  const payload = normalizePostPayload(post)
  if (!payload.title || payload.title.length > 140) throw new Error('Post titles must contain between 1 and 140 characters.')
  if (!payload.content || payload.content.length > 60000) throw new Error('Post content must contain between 1 and 60,000 characters.')

  const categoryId = await resolvePostCategory(client, payload)
  const values = {
    title: payload.title,
    category_id: categoryId,
    excerpt: payload.excerpt,
    content: payload.content,
    featured: payload.featured,
    status: payload.status,
    published_at: payload.published_at,
    updated_at: new Date().toISOString(),
  }
  if (post.slug) values.slug = payload.slug
  if (post.post_kind || post.postKind) values.post_kind = payload.post_kind

  const { data, error } = await client.from('posts')
    .update(values)
    .eq('id', id)
    .select(COMMUNITY_POST_FIELDS)
    .single()
  if (error) throw error
  return formatPostResult(data)
}

export async function deletePost(id) {
  if (!id) throw new Error('Post id is required.')
  const client = requireClient()
  const { data: post, error: loadError } = await client.from('posts')
    .select('post_media(media_url,storage_bucket)')
    .eq('id', id)
    .single()
  if (loadError) throw loadError

  const { error } = await client.from('posts').delete().eq('id', id)
  if (error) throw error

  const mediaByBucket = new Map()
  for (const media of post?.post_media || []) {
    if (!COMMUNITY_MEDIA_BUCKETS.has(media.storage_bucket) && media.storage_bucket !== 'post-media') continue
    if (!mediaByBucket.has(media.storage_bucket)) mediaByBucket.set(media.storage_bucket, [])
    mediaByBucket.get(media.storage_bucket).push(media.media_url)
  }
  try {
    for (const [bucket, paths] of mediaByBucket) {
      if (bucket === 'post-media') {
        const { error: cleanupError } = await client.storage.from(bucket).remove(paths)
        if (cleanupError) throw cleanupError
      } else {
        await removeCommunityMedia(paths, '', bucket)
      }
    }
  } catch (cleanupError) {
    throw new Error(`Post deleted, but attached media cleanup failed: ${cleanupError.message}`)
  }
  return true
}

export async function uploadPostMedia(fileOrPath, optionsOrPostId = {}, maybePostId) {
  let file = fileOrPath
  let options = optionsOrPostId
  if (typeof fileOrPath === 'string' && optionsOrPostId && typeof optionsOrPostId === 'object' && optionsOrPostId.name) {
    file = optionsOrPostId
    options = { postId: fileOrPath }
  }
  if (fileOrPath && typeof fileOrPath === 'object' && fileOrPath.file) {
    file = fileOrPath.file
  }
  if (typeof options === 'string') options = { postId: options }
  if (options == null || typeof options !== 'object') options = {}
  if (maybePostId && !options.postId) options.postId = maybePostId

  if (!file) throw new Error('Choose a file to upload.')
  const client = requireClient()
  const type = validateCommunityMediaFile(file)
  const postKind = options.postKind || (options.postId ? 'article' : 'article')
  const isCommunity = postKind === 'community'
  const bucket = options.bucket || (isCommunity ? BLOG_MEDIA_BUCKET : 'post-media')
  let folder = options.folder
  if (!folder) {
    if (isCommunity) {
      const { data: sessionData, error: sessionError } = await client.auth.getSession()
      if (sessionError) throw sessionError
      const userId = options.userId || sessionData?.session?.user?.id
      if (!userId) throw new Error('Sign in to upload community media.')
      folder = `community/${userId}`
    } else {
      folder = 'post-covers'
    }
  }
  const safeName = String(file.name || 'upload').replace(/[^a-zA-Z0-9._-]/g, '-')
  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const path = `${folder}/${id}-${safeName}`

  const { data, error } = await client.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || getCommunityMediaType(file),
  })
  if (error) throw error
  const uploadedPath = data?.path || path

  if (options.postId) {
    const { error: mediaError } = await client.from('post_media').insert({
      post_id: options.postId,
      media_url: uploadedPath,
      media_type: type,
      display_order: options.displayOrder ?? 0,
      storage_bucket: bucket,
    })
    if (mediaError) {
      await client.storage.from(bucket).remove([uploadedPath])
      throw mediaError
    }
  }
  return uploadedPath
}

async function currentUserId(client) {
  const { data, error } = await client.auth.getSession()
  if (error) throw error
  return data?.session?.user?.id || null
}

export async function getMyPosts(userId) {
  const client = requireClient()
  const resolvedUserId = userId || await currentUserId(client)
  if (!resolvedUserId) throw new Error('Sign in to view your posts.')
  const { data, error } = await client.from('posts')
    .select(`${COMMUNITY_POST_FIELDS},${COMMUNITY_POST_INTERACTION_FIELDS}`)
    .eq('author_id', resolvedUserId)
    .order('created_at', { ascending: false })
  if (error) throw error
  const posts = await withCommunityMediaUrls(data || [])
  return withCommunityPostLikes(posts, resolvedUserId)
}

export async function getDraftPosts(userId) {
  const client = requireClient()
  let query = client.from('posts')
    .select(`${COMMUNITY_POST_FIELDS},${COMMUNITY_POST_INTERACTION_FIELDS}`)
    .eq('status', 'draft')
    .order('created_at', { ascending: false })
  if (userId) query = query.eq('author_id', userId)
  const { data, error } = await query
  if (error) throw error
  const posts = await withCommunityMediaUrls(data || [])
  return withCommunityPostLikes(posts, userId || '')
}

// Compatibility exports for the existing naming conventions.
export const listPublishedBlogPosts = getPublishedPosts
export const getPublishedBlogPost = (slug) => getPostById(slug)
export const saveBlogPost = (post) => post?.id ? updatePost(post.id, post) : createPost(post)
export const deleteBlogPost = deletePost
