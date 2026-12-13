import { useEffect } from 'react'

function setHeadValue(selector, tagName, identityAttribute, identityValue, attribute, value) {
  let element = document.head.querySelector(selector)
  const created = !element
  if (!element) {
    element = document.createElement(tagName)
    element.setAttribute(identityAttribute, identityValue)
    document.head.appendChild(element)
  }
  const previous = element.getAttribute(attribute)
  element.setAttribute(attribute, value)
  return () => {
    if (created) element.remove()
    else if (previous === null) element.removeAttribute(attribute)
    else element.setAttribute(attribute, previous)
  }
}

export default function PageMetadata({ title, description, path, type = 'website', image, noindex = false }) {
  useEffect(() => {
    const previousTitle = document.title
    const canonical = new URL(path || window.location.pathname, window.location.origin).href
    const absoluteImage = image ? new URL(image, window.location.origin).href : ''
    document.title = title

    const cleanups = [
      setHeadValue('meta[name="description"]', 'meta', 'name', 'description', 'content', description),
      setHeadValue('link[rel="canonical"]', 'link', 'rel', 'canonical', 'href', canonical),
      setHeadValue('meta[property="og:title"]', 'meta', 'property', 'og:title', 'content', title),
      setHeadValue('meta[property="og:description"]', 'meta', 'property', 'og:description', 'content', description),
      setHeadValue('meta[property="og:type"]', 'meta', 'property', 'og:type', 'content', type),
      setHeadValue('meta[property="og:url"]', 'meta', 'property', 'og:url', 'content', canonical),
      setHeadValue('meta[name="twitter:card"]', 'meta', 'name', 'twitter:card', 'content', absoluteImage ? 'summary_large_image' : 'summary'),
      setHeadValue('meta[name="twitter:title"]', 'meta', 'name', 'twitter:title', 'content', title),
      setHeadValue('meta[name="twitter:description"]', 'meta', 'name', 'twitter:description', 'content', description),
    ]

    if (absoluteImage) {
      cleanups.push(
        setHeadValue('meta[property="og:image"]', 'meta', 'property', 'og:image', 'content', absoluteImage),
        setHeadValue('meta[name="twitter:image"]', 'meta', 'name', 'twitter:image', 'content', absoluteImage),
      )
    }
    if (noindex) {
      cleanups.push(setHeadValue('meta[name="robots"]', 'meta', 'name', 'robots', 'content', 'noindex, nofollow'))
    }

    return () => {
      document.title = previousTitle
      cleanups.reverse().forEach((cleanup) => cleanup())
    }
  }, [title, description, path, type, image, noindex])

  return null
}
