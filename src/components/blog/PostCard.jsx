import { motion, useReducedMotion } from 'framer-motion'

export default function PostCard({ post, children }) {
  const shouldReduceMotion = useReducedMotion()
  return (
    <motion.article
      className="blog-feed-card"
      data-post-id={post.id}
      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.article>
  )
}
