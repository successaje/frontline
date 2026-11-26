import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform, type HTMLMotionProps } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'

export const EASE_OUT = [0.16, 1, 0.3, 1] as const
export const SPRING = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 } as const

/** Fade and rise into view once, when scrolled to. */
export function Reveal({
  children,
  delay = 0,
  y = 14,
  className,
  as = 'div',
  ...props
}: { children: ReactNode; delay?: number; y?: number; as?: 'div' | 'section' | 'li' } & HTMLMotionProps<'div'>) {
  const reduce = useReducedMotion()
  const Comp = motion[as] as typeof motion.div
  return (
    <Comp
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      transition={{ duration: 0.7, ease: EASE_OUT, delay }}
      className={className}
      {...props}
    >
      {children}
    </Comp>
  )
}

/** Stagger children that are <RevealItem>. */
export function RevealGroup({ children, className, stagger = 0.07 }: { children: ReactNode; className?: string; stagger?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={reduce ? false : 'hidden'}
      whileInView="shown"
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      variants={{ hidden: {}, shown: { transition: { staggerChildren: stagger } } }}
    >
      {children}
    </motion.div>
  )
}

export function RevealItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      variants={{ hidden: { opacity: 0, y: 12 }, shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT } } }}
    >
      {children}
    </motion.div>
  )
}

/** Counts up to `value` the first time it scrolls into view. */
export function NumberTicker({ value, className, format = (n: number) => Math.round(n).toLocaleString('en') }: { value: number; className?: string; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const reduce = useReducedMotion()
  const mv = useMotionValue(reduce ? value : 0)
  const text = useTransform(mv, format)
  useEffect(() => {
    if (!inView || reduce) return
    const c = animate(mv, value, { duration: 1.2, ease: EASE_OUT })
    return () => c.stop()
  }, [inView, reduce, value, mv])
  return (
    <motion.span ref={ref} className={className}>
      {text}
    </motion.span>
  )
}
