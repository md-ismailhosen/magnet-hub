export default function CommentItem({ nested = false, children }) {
  return <article className={`blog-comment-thread${nested ? ' nested' : ''}`}>{children}</article>
}
