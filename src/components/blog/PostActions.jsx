import { Bookmark, BookmarkCheck, Heart, MessageCircle, Share2 } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function PostActions({
  userId,
  liked,
  saved,
  showComments,
  onLike,
  onToggleComments,
  onToggleShare,
  onSave,
  shareOpen,
  shareOptions,
  shareOptionsId,
  likeDisabled = false,
}) {
  return (
    <footer className="blog-feed-actions">
      {userId
        ? <button type="button" className={liked ? 'active' : ''} aria-pressed={liked} onClick={onLike} disabled={likeDisabled}><Heart size={16} fill={liked ? 'currentColor' : 'none'} />{liked ? 'Liked' : 'Like'}</button>
        : <Link to="/login" aria-label="Sign in to like posts"><Heart size={16} />Like</Link>}
      <button type="button" aria-expanded={showComments} onClick={onToggleComments}><MessageCircle size={16} />Comment</button>
      <div className="blog-feed-share-wrap">
        <button type="button" aria-expanded={shareOpen} aria-controls={shareOptionsId} onClick={onToggleShare}><Share2 size={16} />Share</button>
        {shareOpen && shareOptions}
      </div>
      {userId
        ? <button type="button" className={saved ? 'active' : ''} aria-pressed={saved} onClick={onSave}>{saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}{saved ? 'Saved' : 'Save'}</button>
        : <Link to="/login"><Bookmark size={16} />Save</Link>}
    </footer>
  )
}
