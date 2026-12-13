import { useCallback, useEffect, useRef, useState } from 'react'
import { Bold, Code2, Heading2, Italic, Link2, List, ListOrdered } from 'lucide-react'
import { blogHtmlToText, sanitizeBlogHtml } from '../../utils/blogContent'

function safeExternalUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}

export function RichText({ value, className = '' }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(value || '') }} />
}

export default function RichTextEditor({ value, onChange, disabled, onError, emojiInsertion }) {
  const editorRef = useRef(null)
  const selectionRef = useRef(null)
  const [showLinkInput, setShowLinkInput] = useState(false)
  const [linkValue, setLinkValue] = useState('')

  const saveSelection = useCallback(() => {
    const selection = window.getSelection()
    if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
      selectionRef.current = selection.getRangeAt(0).cloneRange()
    }
  }, [])

  const restoreSelection = useCallback(() => {
    if (!selectionRef.current) return
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(selectionRef.current)
  }, [])

  const runCommand = useCallback((command, argument) => {
    editorRef.current?.focus()
    restoreSelection()
    document.execCommand(command, false, argument)
    saveSelection()
    onChange(sanitizeBlogHtml(editorRef.current?.innerHTML || ''))
  }, [onChange, restoreSelection, saveSelection])

  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return
    const html = sanitizeBlogHtml(value || '')
    if (editor.innerHTML !== html) editor.innerHTML = html
  }, [value])

  useEffect(() => {
    if (emojiInsertion) runCommand('insertText', emojiInsertion.value)
  }, [emojiInsertion, runCommand])

  const applyLink = (event) => {
    event.preventDefault()
    const url = safeExternalUrl(linkValue)
    if (!url) {
      onError('Links must start with http:// or https://.')
      return
    }
    runCommand('createLink', url)
    setLinkValue('')
    setShowLinkInput(false)
  }

  return (
    <div className="blog-rich-editor">
      <div className="blog-rich-toolbar" aria-label="Text formatting">
        {[
          [Bold, 'Bold', 'bold'],
          [Italic, 'Italic', 'italic'],
          [Heading2, 'Heading', 'formatBlock', 'h2'],
          [List, 'Bullet list', 'insertUnorderedList'],
          [ListOrdered, 'Numbered list', 'insertOrderedList'],
          [Code2, 'Code block', 'formatBlock', 'pre'],
        ].map(([Icon, label, command, argument]) => (
          <button key={label} type="button" aria-label={label} title={label} disabled={disabled}
            onMouseDown={(event) => { event.preventDefault(); saveSelection() }}
            onClick={() => runCommand(command, argument)}>
            <Icon size={15} />
          </button>
        ))}
        <button type="button" aria-label="Add hyperlink" title="Add hyperlink" disabled={disabled}
          onMouseDown={(event) => { event.preventDefault(); saveSelection() }}
          onClick={() => setShowLinkInput((shown) => !shown)}><Link2 size={15} /></button>
      </div>
      {showLinkInput && <form className="blog-rich-link-form" onSubmit={applyLink}>
        <input type="url" value={linkValue} onChange={(event) => setLinkValue(event.target.value)} placeholder="https://example.com" aria-label="Hyperlink URL" />
        <button type="submit" disabled={disabled}>Insert link</button>
      </form>}
      <div ref={editorRef} className="blog-composer-body blog-rich-editable" role="textbox" aria-label="Post description" aria-multiline="true"
        data-placeholder="What's on your mind? Share something with the MagnetHub community..."
        contentEditable={!disabled} suppressContentEditableWarning
        onInput={(event) => {
          const html = sanitizeBlogHtml(event.currentTarget.innerHTML)
          onChange(blogHtmlToText(html) ? html : '')
        }}
        onMouseUp={saveSelection} onKeyUp={saveSelection} onBlur={saveSelection} />
    </div>
  )
}
