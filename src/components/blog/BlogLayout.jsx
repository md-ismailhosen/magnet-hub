export default function BlogLayout({ hero, left, children, right }) {
  return (
    <>
      {hero}
      {(left || right)
        ? <div className="blog-social-layout">{left}{children}{right}</div>
        : children}
    </>
  )
}
