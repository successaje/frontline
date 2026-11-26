import { Minus, Plus } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef } from 'react'
import { cn } from '@/lib/utils'

/** − value + with an animated digit; arrow keys work on the group. */
export function NumberStepper({
  value,
  min,
  max,
  onChange,
  label,
  className,
}: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  label: string
  className?: string
}) {
  const dir = useRef(1)
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, v))
    if (next === value) return
    dir.current = next > value ? 1 : -1
    onChange(next)
  }
  const btn =
    'flex size-9 items-center justify-center text-fg-muted transition-colors hover:bg-bg-subtle hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent outline-none focus-visible:ring-[3px] focus-visible:ring-ring [&_svg]:size-4'
  return (
    <div
      role="spinbutton"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
          e.preventDefault()
          set(value + 1)
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
          e.preventDefault()
          set(value - 1)
        }
      }}
      className={cn(
        'inline-flex h-9 items-center overflow-hidden rounded-md border border-line bg-surface shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
        className,
      )}
    >
      <button type="button" tabIndex={-1} aria-label={`Decrease ${label}`} className={cn(btn, 'border-r border-line')} disabled={value <= min} onClick={() => set(value - 1)}>
        <Minus />
      </button>
      <span className="relative flex h-full w-11 items-center justify-center overflow-hidden font-mono text-[15px] font-medium tabular">
        <AnimatePresence initial={false} mode="popLayout" custom={dir.current}>
          <motion.span
            key={value}
            custom={dir.current}
            initial={{ y: dir.current * 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: dir.current * -14, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 36 }}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      <button type="button" tabIndex={-1} aria-label={`Increase ${label}`} className={cn(btn, 'border-l border-line')} disabled={value >= max} onClick={() => set(value + 1)}>
        <Plus />
      </button>
    </div>
  )
}
