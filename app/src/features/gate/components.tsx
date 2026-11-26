import { ChevronRight, Clock } from 'lucide-react'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Address } from 'viem'
import { Identicon } from '@/components/ui/identity'
import { Tooltip } from '@/components/ui/overlays'
import { Badge } from '@/components/ui/primitives'
import { formatDuration, relativeTime, shortAddress } from '@/lib/format'
import { STATUS_META, decodeAction, describeAction } from '@/lib/proposals'
import { cn } from '@/lib/utils'
import type { ProposalView } from './hooks'

export function signerName(i: number) {
  return ['Alice', 'Bob', 'Carol', 'Dave', 'Erin', 'Frank', 'Grace', 'Heidi'][i] ?? `Signer ${i + 1}`
}

export function StatusBadge({ p, size = 'md' }: { p: ProposalView; size?: 'sm' | 'md' }) {
  const meta = STATUS_META[p.info.status]
  const extra =
    p.info.status === 'waiting' && p.info.readyIn
      ? ` · ${formatDuration(p.info.readyIn, { compact: true })}`
      : p.info.status === 'needs-approvals' && p.info.missing
        ? ` · ${p.info.missing} more`
        : ''
  return (
    <Badge tone={meta.tone} size={size} dot pulse={p.info.status === 'ready'}>
      {meta.label}
      {extra && <span className="tabular opacity-80">{extra}</span>}
    </Badge>
  )
}

export function ApprovalStack({ signers, approvals, size = 22 }: { signers: readonly Address[]; approvals: number; size?: number }) {
  return (
    <div className="flex items-center -space-x-1.5">
      {signers.map((s, i) => {
        const on = (approvals >> i) & 1
        return (
          <Tooltip key={s} content={`${signerName(i)} · ${shortAddress(s)} · ${on ? 'approved' : 'not yet'}`}>
            <span className={cn('relative rounded-full ring-2 ring-surface transition-opacity', !on && 'opacity-35 grayscale')}>
              <Identicon value={s} size={size} />
              {on ? (
                <span className="absolute -right-0.5 -bottom-0.5 flex size-2.5 items-center justify-center rounded-full bg-ok ring-2 ring-surface" />
              ) : null}
            </span>
          </Tooltip>
        )
      })}
    </div>
  )
}

export function ProposalRow({ p, gate, signers, href }: { p: ProposalView; gate: Address; signers: readonly Address[]; href: string }) {
  const { title, detail } = describeAction(decodeAction(p, gate))
  return (
    <motion.li layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <Link
        to={href}
        className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 transition-colors outline-none hover:bg-bg-subtle focus-visible:bg-bg-subtle sm:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto]"
      >
        <span className="w-8 font-mono text-[12px] text-fg-subtle tabular">#{p.id}</span>
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-medium">{title}</span>
          <span className="block truncate text-[12.5px] text-fg-muted">{detail}</span>
        </span>
        <span className="hidden sm:block">
          <ApprovalStack signers={signers} approvals={p.approvals} size={20} />
        </span>
        <span className="hidden sm:block">
          <StatusBadge p={p} size="sm" />
        </span>
        <ChevronRight className="size-4 text-fg-subtle transition-transform group-hover:translate-x-0.5" />
      </Link>
    </motion.li>
  )
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-xs">
      <p className="flex items-center gap-1.5 text-[12px] text-fg-muted [&_svg]:size-3.5">
        {icon}
        {label}
      </p>
      <p className="mt-1.5 text-xl font-semibold tracking-tight tabular">{value}</p>
      {hint && <p className="mt-0.5 truncate text-[12px] text-fg-subtle">{hint}</p>}
    </div>
  )
}

export function TimeAgo({ ts, now }: { ts: number; now: number }) {
  return (
    <Tooltip content={new Date(ts * 1000).toLocaleString()}>
      <span className="tabular">{relativeTime(ts, now)}</span>
    </Tooltip>
  )
}

export function Countdown({ seconds, label }: { seconds: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 tabular">
      <Clock className="size-3.5 text-warn" />
      {label} {formatDuration(seconds, { compact: true, parts: 3 })}
    </span>
  )
}
