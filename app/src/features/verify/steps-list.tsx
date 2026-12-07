import { Check, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { OperatorMark } from '@/components/brand/ecosystem'
import { Spinner } from '@/components/ui/primitives'
import { shortAddress } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { StepState } from './use-verification'

function detailText(s: StepState) {
  const d = s.detail
  if (!d) return null
  switch (s.id) {
    case 'pin':
      return `Block ${Number(d.block).toLocaleString('en')} · ${(d.operators as string[]).join(' + ')}`
    case 'circuit':
      return `Circuit #${d.id} on ${shortAddress(d.cpu as string)}`
    case 'gate':
      return `Gate ${shortAddress(d.gate as string)}`
    case 'store':
      return `Implementation ${shortAddress(d.implementation as string)}`
    case 'release':
      return `Release v${d.version} · proposal #${d.proposalId}`
    case 'policy':
      return d.checked ? `${d.gates} gates, every input checked` : 'Could not be checked exhaustively'
    case 'manifest':
      return `${d.files} files · ${String(d.sha256).slice(0, 10)}…`
  }
}

export function StepsList({ steps, className }: { steps: StepState[]; className?: string }) {
  return (
    <ol className={cn('relative space-y-0', className)} aria-live="polite">
      {steps.map((s, i) => {
        const last = i === steps.length - 1
        return (
          <li key={s.id} className="relative flex gap-3.5 pb-4 last:pb-0">
            {!last && (
              <span aria-hidden className="absolute top-7 bottom-0 left-[11px] w-px bg-line">
                <motion.span
                  className="absolute inset-x-0 top-0 bg-ok"
                  initial={false}
                  animate={{ height: s.status === 'done' ? '100%' : '0%' }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                />
              </span>
            )}
            <span
              className={cn(
                'relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-300',
                s.status === 'done' && 'border-ok bg-ok text-white',
                s.status === 'failed' && 'border-bad bg-bad text-white',
                s.status === 'running' && 'border-brand-line bg-brand-soft text-brand',
                s.status === 'pending' && 'border-line bg-surface text-fg-subtle',
              )}
            >
              <AnimatePresence mode="wait" initial={false}>
                {s.status === 'done' ? (
                  <motion.span key="d" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 28 }}>
                    <Check className="size-3.5" strokeWidth={3} />
                  </motion.span>
                ) : s.status === 'failed' ? (
                  <motion.span key="f" initial={{ scale: 0.4 }} animate={{ scale: 1 }}>
                    <X className="size-3.5" strokeWidth={3} />
                  </motion.span>
                ) : s.status === 'running' ? (
                  <Spinner key="r" className="size-3.5" />
                ) : (
                  <span key="p" className="text-[10px] font-medium">
                    {i + 1}
                  </span>
                )}
              </AnimatePresence>
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn('text-[14px] leading-snug transition-colors', s.status === 'pending' ? 'text-fg-subtle' : 'text-fg', s.status === 'failed' && 'text-bad')}>
                {s.label}
              </p>
              <AnimatePresence initial={false}>
                {s.detail && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="flex items-center gap-2 overflow-hidden font-mono text-[12px] text-fg-subtle"
                  >
                    {detailText(s)}
                    {s.id === 'pin' &&
                      Array.isArray(s.detail?.operators) &&
                      (s.detail.operators as string[]).map((op) => <OperatorMark key={op} name={op} className="size-3.5" />)}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
