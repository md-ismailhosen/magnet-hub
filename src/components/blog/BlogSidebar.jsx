export default function BlogSidebar({ side = 'left', label, children }) {
  return (
    <aside className={`blog-social-${side}`} aria-label={label}>
      {children}
    </aside>
  )
}
