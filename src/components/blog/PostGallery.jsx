import { useRef, useState } from 'react'
import ImageLightbox from './ImageLightbox.jsx'

function publicCatalogImage(path) {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL
  if (!baseUrl || !path) return ''
  return `${baseUrl}/storage/v1/object/public/catalog-media/${path.split('/').map(encodeURIComponent).join('/')}`
}

function getImageItems(post) {
  const paths = Array.isArray(post.image_paths) && post.image_paths.length
    ? post.image_paths
    : [post.featured_image_path].filter(Boolean)
  const urls = Array.isArray(post.image_urls) ? post.image_urls : []
  return paths.map((path, index) => ({
    path,
    src: urls[index] || (path?.startsWith('community/') ? post.featured_image_url : publicCatalogImage(path)),
  })).filter((item) => item.src)
}

export default function PostGallery({ post, className = '' }) {
  const images = getImageItems(post)
  const [selectedIndex, setSelectedIndex] = useState(null)
  const triggerRef = useRef(null)
  const closeViewer = () => {
    setSelectedIndex(null)
    triggerRef.current?.focus()
  }

  if (!images.length) return null
  const visibleImages = images.slice(0, 4)

  return <>
    <div className={`blog-image-gallery${className ? ` ${className}` : ''}`} data-count={Math.min(images.length, 4)}>
      {visibleImages.map((image, index) => {
        const remaining = images.length - 4
        return <button
          type="button"
          className="blog-image-gallery-item"
          key={image.path || image.src}
          onClick={(event) => {
            triggerRef.current = event.currentTarget
            setSelectedIndex(index)
          }}
          aria-label={`View image ${index + 1} of ${images.length}`}
        >
          <img src={image.src} alt={`${post.title} image ${index + 1}`} loading="lazy" />
          {index === 3 && remaining > 0 && <span className="blog-image-gallery-more">+{remaining}</span>}
        </button>
      })}
    </div>
    {selectedIndex !== null && <ImageLightbox
      images={images}
      selectedIndex={selectedIndex}
      onSelect={setSelectedIndex}
      onClose={closeViewer}
      title={post.title}
    />}
  </>
}
