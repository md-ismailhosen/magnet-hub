import { ImagePlus, Pencil, Video } from 'lucide-react'

export default function CreatePostComposer({
  authorName,
  authorAvatar,
  disabled,
  onOpen,
  previewText,
}) {
  return (
    <section className="blog-composer-launcher" aria-label="Create a community post">
      <div className="blog-composer-heading">
        <span className="blog-avatar" aria-hidden="true">
          <span>{authorName.slice(0, 1).toLocaleUpperCase()}</span>
          {authorAvatar && <img src={authorAvatar} alt="" onError={(event) => event.currentTarget.remove()} />}
        </span>
        <div><strong>{authorName}</strong><span>Share something with the community</span></div>
      </div>
      <button type="button" className="blog-composer-launch" onClick={onOpen} disabled={disabled}>
        {previewText || "What's on your mind? Share something with the MagnetHub community..."}
      </button>
      <div className="blog-composer-launch-actions">
        <button type="button" onClick={onOpen} disabled={disabled}><ImagePlus size={16} />Photo</button>
        <button type="button" onClick={onOpen} disabled={disabled}><Video size={16} />Video</button>
        <button type="button" className="blog-create-post" onClick={onOpen} disabled={disabled}><Pencil size={15} />Create Post</button>
      </div>
    </section>
  )
}
