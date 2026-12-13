import { Hash } from 'lucide-react'

export default function CategoryFilter({ categories, activeCategory, onSelect }) {
  if (!categories.length) return null

  return (
    <div className="blog-social-topics">
      <span className="blog-sidebar-label">Categories</span>
      {categories.map(({ name }) => (
        <button
          type="button"
          className={activeCategory === name ? 'active' : ''}
          key={name}
          onClick={() => onSelect(name)}
        >
          <Hash size={14} />
          {name}
        </button>
      ))}
    </div>
  )
}
