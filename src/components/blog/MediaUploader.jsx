export default function MediaUploader({ children, onFiles, disabled, status }) {
  return (
    <div
      className="blog-media-dropzone"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        if (!disabled) onFiles(Array.from(event.dataTransfer.files || []))
      }}
    >
      {children}
      {status && <p className="blog-media-status" role="status">{status}</p>}
    </div>
  )
}
