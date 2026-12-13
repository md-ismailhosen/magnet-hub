const ALLOWED_TAGS = new Set([
  'A', 'B', 'BLOCKQUOTE', 'BR', 'CODE', 'DIV', 'EM', 'H2', 'H3', 'H4',
  'I', 'LI', 'OL', 'P', 'PRE', 'S', 'STRONG', 'U', 'UL',
])
const DROP_TAGS = new Set(['EMBED', 'IFRAME', 'MATH', 'OBJECT', 'SCRIPT', 'STYLE', 'SVG'])

function isSafeLink(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

function sanitizeNode(node, documentRef) {
  if (node.nodeType === Node.TEXT_NODE) return documentRef.createTextNode(node.textContent || '')
  if (node.nodeType !== Node.ELEMENT_NODE) return documentRef.createDocumentFragment()

  const fragment = documentRef.createDocumentFragment()
  const tagName = node.tagName.toUpperCase()
  if (DROP_TAGS.has(tagName)) return fragment
  if (!ALLOWED_TAGS.has(tagName)) {
    for (const child of node.childNodes) fragment.append(sanitizeNode(child, documentRef))
    return fragment
  }

  const element = documentRef.createElement(tagName.toLowerCase())
  if (tagName === 'A') {
    const href = node.getAttribute('href') || ''
    if (isSafeLink(href)) {
      element.setAttribute('href', new URL(href).href)
      element.setAttribute('target', '_blank')
      element.setAttribute('rel', 'noopener noreferrer')
    }
  }
  for (const child of node.childNodes) element.append(sanitizeNode(child, documentRef))
  return element
}

export function sanitizeBlogHtml(value = '') {
  if (typeof DOMParser === 'undefined') return String(value)
  const source = String(value)
  if (!source.trim()) return ''
  const hasMarkup = /<\/?[a-z][\s\S]*>/i.test(source)
  const html = hasMarkup
    ? source
    : source.split(/\r?\n/).map((line) => `<p>${line || '<br>'}</p>`).join('')
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const output = document.createElement('div')
  for (const child of parsed.body.childNodes) output.append(sanitizeNode(child, document))
  return output.innerHTML
}

export function blogHtmlToText(value = '') {
  const html = sanitizeBlogHtml(value)
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]*>/g, ' ').trim()
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  return (parsed.body.textContent || '').replace(/\s+/g, ' ').trim()
}
