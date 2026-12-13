import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownWideNarrow, ArrowLeft, ArrowUpWideNarrow, Check, FileText,
  FolderPlus, MessageCircle, Pencil, Plus, Search, Send, Trash2, TrendingUp,
  X,
} from 'lucide-react'
import {
  deleteAdminBlogCategory, deleteAdminBlogComment, deleteBlogPost, listAdminBlogCategories,
  listAdminBlogComments, listBlogPosts, saveAdminBlogCategory, saveBlogPost, setBlogPostPublished,
} from '../../services/adminService'
import './BlogManagement.css'

const EMPTY_POST = {
  title: '',
  slug: '',
  category: 'Learning',
  excerpt: '',
  body: '',
  featured: false,
  featuredImagePath: '',
}

const dateLabel = (value) => value
  ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  : 'Not published'

function BlogAdminDashboard() {
  const [section, setSection] = useState('posts')
  const [posts, setPosts] = useState([])
  const [categories, setCategories] = useState([])
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [postEditorOpen, setPostEditorOpen] = useState(false)
  const [editingPost, setEditingPost] = useState(null)
  const [postDraft, setPostDraft] = useState(EMPTY_POST)
  const [categoryDraft, setCategoryDraft] = useState('')
  const [editingCategory, setEditingCategory] = useState(null)

  const loadData = async (includeComments = section === 'comments') => {
    setLoading(true)
    setError('')
    try {
      const [postRows, categoryRows, commentRows] = await Promise.all([
        listBlogPosts(),
        listAdminBlogCategories(),
        includeComments ? listAdminBlogComments() : Promise.resolve(null),
      ])
      setPosts(postRows)
      setCategories(categoryRows)
      if (commentRows) setComments(commentRows)
    } catch (cause) {
      setError(cause.message || 'Unable to load blog management data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData(section === 'comments')
  }, [section])

  const filteredPosts = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    const result = posts.filter((post) => {
      const matchesTerm = !term || [
        post.title, post.slug, post.category, post.excerpt, post.author_name,
      ].some((value) => value?.toLocaleLowerCase().includes(term))
      return matchesTerm
        && (statusFilter === 'all' || (statusFilter === 'published' ? post.published : !post.published))
        && (categoryFilter === 'all' || post.category === categoryFilter)
    })
    return result.sort((first, second) => {
      if (sortBy === 'oldest') return new Date(first.created_at) - new Date(second.created_at)
      if (sortBy === 'title') return first.title.localeCompare(second.title)
      if (sortBy === 'engagement') return engagement(second) - engagement(first)
      return new Date(second.created_at) - new Date(first.created_at)
    })
  }, [posts, query, statusFilter, categoryFilter, sortBy])

  const publishedCount = posts.filter((post) => post.published).length
  const draftCount = posts.length - publishedCount
  const interactionCount = posts.reduce((total, post) => total + engagement(post), 0)

  const runAction = async (action, successMessage, refreshComments = section === 'comments') => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(successMessage)
      await loadData(refreshComments)
    } catch (cause) {
      setError(cause.message || 'The requested change could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const startNewPost = () => {
    setEditingPost(null)
    setPostDraft({ ...EMPTY_POST, category: categories[0]?.name || 'Learning' })
    setPostEditorOpen(true)
  }

  const startEditPost = (post) => {
    setEditingPost(post)
    setPostDraft({
      title: post.title || '',
      slug: post.slug || '',
      category: post.category || categories[0]?.name || 'Learning',
      excerpt: post.excerpt || '',
      body: post.body || '',
      featured: Boolean(post.featured),
      featuredImagePath: post.featured_image_path || '',
    })
    setPostEditorOpen(true)
  }

  const savePost = async (published) => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await saveBlogPost({
        ...postDraft,
        id: editingPost?.id,
        published,
        publishedAt: published ? (editingPost?.published_at || new Date().toISOString()) : null,
      })
      setPostEditorOpen(false)
      setEditingPost(null)
      setPostDraft(EMPTY_POST)
      setNotice(published ? 'Post published.' : 'Draft saved.')
      await loadData(false)
    } catch (cause) {
      setError(cause.message || 'Unable to save this post.')
    } finally {
      setSaving(false)
    }
  }

  const saveCategory = (event) => {
    event.preventDefault()
    return runAction(async () => {
      await saveAdminBlogCategory({ id: editingCategory?.id, name: categoryDraft })
      setCategoryDraft('')
      setEditingCategory(null)
    }, editingCategory ? 'Category updated.' : 'Category created.', false)
  }

  const editCategory = (category) => {
    setEditingCategory(category)
    setCategoryDraft(category.name)
  }

  const cancelCategoryEdit = () => {
    setEditingCategory(null)
    setCategoryDraft('')
  }

  return (
    <main className="page-shell blog-management-page">
      <div className="blog-management-wrap">
        <Link className="blog-management-back" to="/admin/dashboard"><ArrowLeft size={15} /> Admin dashboard</Link>
        <header className="blog-management-header">
          <div>
            <span className="blog-management-eyebrow">CONTENT STUDIO</span>
            <h1>Blog management</h1>
            <p>Create, organize, and moderate everything published on your blog.</p>
          </div>
          {section === 'posts' && <button className="blog-management-primary" type="button" onClick={startNewPost}><Plus size={16} /> New post</button>}
        </header>

        <section className="blog-management-stats" aria-label="Blog overview">
          <StatCard icon={<FileText size={17} />} label="Total posts" value={posts.length} detail="Articles and community posts" />
          <StatCard icon={<Check size={17} />} label="Published" value={publishedCount} detail="Live on the blog" />
          <StatCard icon={<Pencil size={17} />} label="Drafts" value={draftCount} detail="Not visible to readers" />
          <StatCard icon={<TrendingUp size={17} />} label="Interactions" value={interactionCount} detail="Likes, shares, and comments" />
        </section>

        <nav className="blog-management-tabs" aria-label="Blog management sections">
          {[
            ['posts', 'Posts', FileText],
            ['categories', 'Categories', FolderPlus],
            ['comments', 'Comments', MessageCircle],
          ].map(([key, label, Icon]) => (
            <button type="button" key={key} className={section === key ? 'active' : ''} onClick={() => setSection(key)}>
              <Icon size={15} /> {label}
              {key === 'posts' && <span>{posts.length}</span>}
              {key === 'categories' && <span>{categories.length}</span>}
              {key === 'comments' && <span>{posts.reduce((total, post) => total + Number(post.comments_count || 0), 0)}</span>}
            </button>
          ))}
        </nav>

        {error && <div className="blog-management-alert error" role="alert">{error}</div>}
        {notice && <div className="blog-management-alert success" role="status">{notice}</div>}

        {section === 'posts' && (
          <section className="blog-management-panel">
            <div className="blog-management-panel-heading">
              <div><h2>All posts</h2><p>Search, filter, and manage published posts and drafts.</p></div>
            </div>
            <div className="blog-management-filters">
              <label className="blog-management-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search posts..." aria-label="Search posts" /></label>
              <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option>
              </select>
              <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="all">All categories</option>
                {categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}
              </select>
              <label className="blog-management-sort"><ArrowDownWideNarrow size={15} /><select aria-label="Sort posts" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="engagement">Most engaged</option>
              </select></label>
            </div>
            {loading ? <div className="blog-management-empty">Loading posts…</div> : filteredPosts.length ? (
              <div className="blog-management-table-wrap">
                <table className="blog-management-table">
                  <thead><tr><th>Post</th><th>Status</th><th>Engagement</th><th>Updated</th><th><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>{filteredPosts.map((post) => (
                    <tr key={post.id}>
                      <td><div className="blog-management-post-title"><strong>{post.title}</strong><span>{post.category || 'Uncategorized'} · {post.post_kind === 'community' ? 'Community' : 'Article'}</span></div></td>
                      <td><span className={`blog-management-status ${post.published ? 'published' : 'draft'}`}><i />{post.published ? 'Published' : 'Draft'}</span></td>
                      <td><div className="blog-management-engagement"><span><TrendingUp size={13} /> {post.likes_count || 0} likes</span><span><Send size={12} /> {post.shares_count || 0} shares</span><span><MessageCircle size={13} /> {post.comments_count || 0}</span></div></td>
                      <td className="blog-management-date">{dateLabel(post.published_at || post.created_at)}</td>
                      <td><div className="blog-management-actions">
                        <button type="button" onClick={() => startEditPost(post)} aria-label={`Edit ${post.title}`} title="Edit"><Pencil size={14} /></button>
                        <button type="button" className={post.published ? 'unpublish' : 'publish'} onClick={() => runAction(() => setBlogPostPublished(post.id, !post.published, post.published_at), post.published ? 'Post unpublished.' : 'Post published.', false)} disabled={saving} aria-label={post.published ? `Unpublish ${post.title}` : `Publish ${post.title}`} title={post.published ? 'Unpublish' : 'Publish'}>{post.published ? <ArrowUpWideNarrow size={14} /> : <Check size={14} />}</button>
                        <button type="button" className="delete" onClick={() => {
                          if (window.confirm(`Delete “${post.title}”? This cannot be undone.`)) runAction(() => deleteBlogPost(post.id), 'Post deleted.', false)
                        }} disabled={saving} aria-label={`Delete ${post.title}`} title="Delete"><Trash2 size={14} /></button>
                      </div></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <div className="blog-management-empty">No posts match these filters.</div>}
          </section>
        )}

        {section === 'categories' && (
          <section className="blog-management-panel">
            <div className="blog-management-panel-heading">
              <div><h2>Categories</h2><p>Keep topics organized. Renaming a category updates its posts.</p></div>
            </div>
            <form className="blog-management-category-form" onSubmit={saveCategory}>
              <label><span className="sr-only">Category name</span><input value={categoryDraft} onChange={(event) => setCategoryDraft(event.target.value)} placeholder="e.g. Digital marketing" required maxLength={80} /></label>
              <button className="blog-management-primary" type="submit" disabled={saving}>{editingCategory ? <Check size={15} /> : <Plus size={15} />}{editingCategory ? 'Save category' : 'Add category'}</button>
              {editingCategory && <button className="blog-management-secondary" type="button" onClick={cancelCategoryEdit}><X size={15} /> Cancel</button>}
            </form>
            {loading ? <div className="blog-management-empty">Loading categories…</div> : categories.length ? (
              <div className="blog-management-category-list">
                {categories.map((category) => {
                  const usage = posts.filter((post) => post.category === category.name).length
                  return <article key={category.id}><div className="blog-management-category-icon"><FolderPlus size={16} /></div><div className="blog-management-category-info"><strong>{category.name}</strong><span>/{category.slug} · {usage} {usage === 1 ? 'post' : 'posts'}</span></div><div className="blog-management-category-actions">
                    <button type="button" onClick={() => editCategory(category)} aria-label={`Rename ${category.name}`}><Pencil size={14} /> Rename</button>
                    <button type="button" className="delete" disabled={saving} onClick={() => {
                      if (window.confirm(`Delete category “${category.name}”? Categories used by posts cannot be deleted.`)) runAction(() => deleteAdminBlogCategory(category.id), 'Category deleted.', false)
                    }}><Trash2 size={14} /> Delete</button>
                  </div></article>
                })}
              </div>
            ) : <div className="blog-management-empty">No categories yet. Add one above.</div>}
          </section>
        )}

        {section === 'comments' && (
          <section className="blog-management-panel">
            <div className="blog-management-panel-heading">
              <div><h2>Comments</h2><p>Review community discussion and remove comments when needed.</p></div>
              <span className="blog-management-count">{comments.length} total</span>
            </div>
            {loading ? <div className="blog-management-empty">Loading comments…</div> : comments.length ? (
              <div className="blog-management-comment-list">{comments.map((comment) => (
                <article key={comment.id}>
                  <div className="blog-management-comment-avatar">{(comment.author_name || 'M').trim().slice(0, 1).toLocaleUpperCase()}</div>
                  <div className="blog-management-comment-content">
                    <div className="blog-management-comment-meta"><strong>{comment.author_name || 'Member'}</strong><time>{dateLabel(comment.created_at)}</time>{comment.parent_id && <span>Reply</span>}</div>
                    <p>{comment.body}</p>
                    <Link to={comment.post?.slug ? `/blog/${encodeURIComponent(comment.post.slug)}` : '/blog'} target="_blank" rel="noreferrer">{comment.post?.title || 'Post'} ↗</Link>
                  </div>
                  <button type="button" className="blog-management-comment-delete" disabled={saving} onClick={() => {
                    if (window.confirm('Delete this comment? Replies to it will remain in the discussion.')) runAction(() => deleteAdminBlogComment(comment.id), 'Comment deleted.')
                  }} aria-label={`Delete comment by ${comment.author_name || 'member'}`} title="Delete comment"><Trash2 size={15} /></button>
                </article>
              ))}</div>
            ) : <div className="blog-management-empty">There are no comments to moderate.</div>}
          </section>
        )}

        {postEditorOpen && <div className="blog-management-modal-backdrop" onMouseDown={(event) => { if (!saving && event.target === event.currentTarget) setPostEditorOpen(false) }}>
          <section className="blog-management-modal" role="dialog" aria-modal="true" aria-labelledby="blog-editor-title">
            <header><div><span className="blog-management-eyebrow">{editingPost ? 'EDIT POST' : 'NEW POST'}</span><h2 id="blog-editor-title">{editingPost ? 'Edit post' : 'Create a post'}</h2></div><button type="button" onClick={() => setPostEditorOpen(false)} disabled={saving} aria-label="Close editor"><X size={18} /></button></header>
            <form onSubmit={(event) => { event.preventDefault(); savePost(Boolean(editingPost?.published)) }}>
              <label>Post title<input value={postDraft.title} onChange={(event) => setPostDraft((draft) => ({ ...draft, title: event.target.value }))} required minLength={3} maxLength={180} autoFocus /></label>
              <label>URL slug<input value={postDraft.slug} onChange={(event) => setPostDraft((draft) => ({ ...draft, slug: event.target.value }))} placeholder="Generated from the title" /></label>
              <label>Category<select value={postDraft.category} onChange={(event) => setPostDraft((draft) => ({ ...draft, category: event.target.value }))}>
                {categories.map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}
                {!categories.length && <option value="Learning">Learning</option>}
              </select></label>
              <label>Short description<textarea rows="2" maxLength={280} value={postDraft.excerpt} onChange={(event) => setPostDraft((draft) => ({ ...draft, excerpt: event.target.value }))} placeholder="A short summary for the post card" /></label>
              <label>Post content<textarea className="blog-management-body-input" rows="9" value={postDraft.body} onChange={(event) => setPostDraft((draft) => ({ ...draft, body: event.target.value }))} required placeholder="Write the post content…" /></label>
              <label className="blog-management-checkbox"><input type="checkbox" checked={postDraft.featured} onChange={(event) => setPostDraft((draft) => ({ ...draft, featured: event.target.checked }))} /> Feature this post on the blog</label>
              <footer>
                <button type="button" className="blog-management-secondary" onClick={() => setPostEditorOpen(false)} disabled={saving}>Cancel</button>
                <button type="button" className="blog-management-secondary" onClick={() => savePost(false)} disabled={saving}>{editingPost ? 'Save as draft' : 'Save draft'}</button>
                <button type="submit" className="blog-management-primary" disabled={saving}>{editingPost?.published ? 'Save changes' : 'Publish post'}</button>
              </footer>
            </form>
          </section>
        </div>}
      </div>
    </main>
  )
}

function engagement(post) {
  return Number(post.likes_count || 0) + Number(post.shares_count || 0) + Number(post.comments_count || 0)
}

function StatCard({ icon, label, value, detail }) {
  return <article className="blog-management-stat"><span>{icon}</span><div><small>{label}</small><strong>{Number(value).toLocaleString()}</strong><p>{detail}</p></div></article>
}

export default BlogAdminDashboard
