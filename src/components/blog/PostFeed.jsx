import { BookOpen, ChevronRight } from 'lucide-react'

export function PostFeedSkeletons() {
  return <div className="blog-feed-skeleton-list" role="status" aria-label="Loading posts">
    {[0, 1, 2].map((item) => <article className="blog-feed-skeleton" key={item} aria-hidden="true">
      <div className="blog-skeleton-author"><span /><div><i /><i /></div></div>
      <i className="blog-skeleton-title" />
      <i /><i className="blog-skeleton-line short" />
      <div className="blog-skeleton-media" />
      <div className="blog-skeleton-actions"><i /><i /><i /></div>
    </article>)}
    <span className="sr-only">Loading posts…</span>
  </div>
}

export default function PostFeed({
  posts,
  loading,
  configured,
  renderPost,
  emptyTitle,
  emptyDescription,
  visibleCount,
  onLoadMore,
}) {
  if (loading) return <PostFeedSkeletons />
  if (!configured) return null
  if (!posts.length) {
    return <div className="blog-feed-empty">
      <span className="blog-empty-icon"><BookOpen size={20} /></span>
      <strong>{emptyTitle}</strong>
      <p>{emptyDescription}</p>
    </div>
  }

  return <>
    <div className="blog-feed-list">{posts.slice(0, visibleCount).map(renderPost)}</div>
    {posts.length > visibleCount && <button type="button" className="blog-load-more" onClick={onLoadMore}>Load more posts <ChevronRight size={15} /></button>}
  </>
}
