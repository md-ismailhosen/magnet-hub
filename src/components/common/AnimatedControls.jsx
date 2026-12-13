import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'

const MotionRouterLink = motion.create(Link)

export function AnimatedButton({ children, ...props }) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <motion.button
      whileHover={shouldReduceMotion ? undefined : { scale: 1.025 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.975 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
      {...props}
    >
      {children}
    </motion.button>
  )
}

export function AnimatedLink({ children, ...props }) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <MotionRouterLink
      whileHover={shouldReduceMotion ? undefined : { scale: 1.025 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.975 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
      {...props}
    >
      {children}
    </MotionRouterLink>
  )
}
