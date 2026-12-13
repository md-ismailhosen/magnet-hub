import { Bookmark, BookmarkCheck, Copy, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function PostMenu({ canManage, isAdmin, isOwner, post, saved, userId, onEdit, onDelete, onSave, onCopy }) {
  return (
    <details className="blog-feed-menu">
      <summary className="blog-feed-menu-toggle" aria-label="Post options"><MoreHorizontal size={19} /></summary>
      <div className="blog-feed-menu-items">
        {canManage && <button type="button" onClick={() => onEdit(post, isAdmin && !isOwner)}><Pencil size={15} />Edit Post</button>}
        {canManage && <button type="button" className="danger" onClick={() => onDelete(post, isAdmin && !isOwner)}><Trash2 size={15} />Delete Post</button>}
        <button type="button" onClick={onCopy}><Copy size={15} />Copy Post Link</button>
        {userId
          ? <button type="button" onClick={() => onSave(post.id)}>{saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}{saved ? 'Unsave Post' : 'Save Post'}</button>
          : <Link to="/login"><Bookmark size={15} />Save Post</Link>}
      </div>
    </details>
  )
}
