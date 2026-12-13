import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

export default function ImageLightbox({ images, selectedIndex, onSelect, onClose, title }) {
  const closeButtonRef = useRef(null)
  const viewerRef = useRef(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        onSelect((selectedIndex - 1 + images.length) % images.length)
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        onSelect((selectedIndex + 1) % images.length)
      }
      if (event.key === 'Tab') {
        const controls = [...(viewerRef.current?.querySelectorAll('button:not(:disabled)') || [])]
        if (!controls.length) return
        const firstControl = controls[0]
        const lastControl = controls[controls.length - 1]
        if (event.shiftKey && document.activeElement === firstControl) {
          event.preventDefault()
          lastControl.focus()
        } else if (!event.shiftKey && document.activeElement === lastControl) {
          event.preventDefault()
          firstControl.focus()
        }
      }
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)
    closeButtonRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [images.length, onClose, onSelect, selectedIndex])

  const activeImage = images[selectedIndex]
  if (!activeImage) return null

  return createPortal(<div
    ref={viewerRef}
    className="blog-image-viewer-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label={`Image viewer: ${title}`}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
  >
    <header className="blog-image-viewer-header">
      <span>{title}</span>
      <span aria-live="polite">{selectedIndex + 1} / {images.length}</span>
      <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Close image viewer"><X size={21} /></button>
    </header>
    {images.length > 1 && <>
      <button type="button" className="blog-image-viewer-nav previous" onClick={() => onSelect((selectedIndex - 1 + images.length) % images.length)} aria-label="Previous image"><ChevronLeft size={25} /></button>
      <button type="button" className="blog-image-viewer-nav next" onClick={() => onSelect((selectedIndex + 1) % images.length)} aria-label="Next image"><ChevronRight size={25} /></button>
    </>}
    <img className="blog-image-viewer-image" src={activeImage.src} alt={`${title} image ${selectedIndex + 1}`} />
  </div>, document.body)
}
