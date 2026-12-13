export default function CommentSection({ children, label = 'Post comments' }) {
  return <section className="blog-feed-comments" aria-label={label}>{children}</section>
}
