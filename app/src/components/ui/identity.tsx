import { Check, Copy, ExternalLink } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { shortAddress, shortHash } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Tooltip } from './overlays'

/* ------------------------------------------------------------------ Copy */

export function useCopy(timeout = 1400) {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), timeout)
      } catch {
        toast.error('Could not copy to the clipboard')
      }
    },
    [timeout],
  )
  return { copied, copy }
}

export function CopyButton({ value, label = 'Copy', className }: { value: string; label?: string; className?: string }) {
  const { copied, copy } = useCopy()
  return (
    <Tooltip content={copied ? 'Copied' : label}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          void copy(value)
        }}
        aria-label={label}
        className={cn(
          'relative inline-flex size-6 shrink-0 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-bg-subtle hover:text-fg',
          className,
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={copied ? 'y' : 'n'}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.15 }}
            className="flex"
          >
            {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
          </motion.span>
        </AnimatePresence>
      </button>
    </Tooltip>
  )
}

/* ------------------------------------------------------------------ Identicon */

function hashString(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Deterministic gradient avatar with a 5x5 mirrored pattern, drawn locally (no network). */
export function Identicon({ value, size = 20, className }: { value: string; size?: number; className?: string }) {
  const { from, to, cells } = useMemo(() => {
    const v = value.toLowerCase()
    const h = hashString(v)
    const h2 = hashString(v + ':2')
    const hue = h % 360
    const cells: [number, number][] = []
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 3; x++) if ((h2 >> (y * 3 + x)) & 1) cells.push([x, y], ...(x < 2 ? ([[4 - x, y]] as [number, number][]) : []))
    return { from: `oklch(0.72 0.14 ${hue})`, to: `oklch(0.55 0.17 ${(hue + 50) % 360})`, cells }
  }, [value])
  const gid = `ig-${hashString(value).toString(36)}`
  return (
    <svg viewBox="0 0 10 10" width={size} height={size} className={cn('shrink-0 rounded-full', className)} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      </defs>
      <rect width="10" height="10" fill={`url(#${gid})`} />
      {cells.map(([x, y], i) => (
        <rect key={i} x={2.5 + x} y={2.5 + y} width="1" height="1" fill="white" opacity="0.55" />
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ Address / Hash */

export function Address({
  value,
  label,
  explorer,
  className,
  copy = true,
  full = false,
  avatar = true,
}: {
  value: string
  label?: ReactNode
  explorer?: string | null
  className?: string
  copy?: boolean
  full?: boolean
  avatar?: boolean
}) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      {avatar && <Identicon value={value} size={18} />}
      <Tooltip content={full ? null : value}>
        <span className="truncate font-mono text-[12.5px] text-fg tabular">
          {label ?? (full ? value : shortAddress(value))}
        </span>
      </Tooltip>
      {copy && <CopyButton value={value} label="Copy address" />}
      {explorer && (
        <Tooltip content="Open in explorer">
          <a
            href={`${explorer}/address/${value}`}
            target="_blank"
            rel="noreferrer"
            aria-label="Open in explorer"
            className="inline-flex size-6 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-bg-subtle hover:text-fg"
          >
            <ExternalLink className="size-3.5" />
          </a>
        </Tooltip>
      )}
    </span>
  )
}

export function Hash({ value, className, copy = true }: { value: string; className?: string; copy?: boolean }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1', className)}>
      <Tooltip content={value}>
        <span className="truncate font-mono text-[12.5px] text-fg-muted tabular">{shortHash(value)}</span>
      </Tooltip>
      {copy && <CopyButton value={value} label="Copy hash" />}
    </span>
  )
}
