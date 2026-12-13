import { motion, useReducedMotion } from 'framer-motion'

export default function CreatePostModal({ open, onClose, children, disabled = false }) {
  const shouldReduceMotion = useReducedMotion()
  if (!open) return null

  return (
    <motion.div
      className="blog-modal-backdrop"
      onMouseDown={(event) => { if (!disabled && event.target === event.currentTarget) onClose() }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
    >
      {children}
    </motion.div>
  )
}
