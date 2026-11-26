import { Check, Clock, FileCode2, Ban, ShieldCheck, Wallet } from 'lucide-react'
import { motion, useInView } from 'motion/react'
import { useRef } from 'react'
import { Identicon } from '@/components/ui/identity'
import { cn } from '@/lib/utils'

const appear = (i: number, inView: boolean) => ({
  initial: { opacity: 0, y: 8 },
  animate: inView ? { opacity: 1, y: 0 } : {},
  transition: { delay: 0.15 + i * 0.12, duration: 0.5, ease: [0.16, 1, 0.3, 1] as const },
})

function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('relative flex h-44 items-center justify-center overflow-hidden rounded-xl border border-line bg-bg-subtle bg-grid', className)}>
      {children}
    </div>
  )
}

export function ApproveArt() {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const signers = [
    ['Alice', '0xa11ce', true],
    ['Bob', '0xb0b', true],
    ['Carol', '0xca201', false],
  ] as const
  return (
    <Frame>
      <div ref={ref} className="flex items-center gap-5">
        <div className="space-y-1.5">
          {signers.map(([n, a, ok], i) => (
            <motion.div key={n} {...appear(i, inView)} className="flex w-32 items-center gap-2 rounded-md border border-line bg-surface px-2 py-1.5 shadow-xs">
              <Identicon value={a} size={16} />
              <span className="flex-1 text-[12px] font-medium">{n}</span>
              {ok ? <Check className="size-3.5 text-ok" strokeWidth={2.5} /> : <span className="size-3.5 rounded-full border border-line-strong" />}
            </motion.div>
          ))}
          <motion.div {...appear(3, inView)} className="flex w-32 items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-2 py-1.5 text-warn">
            <Clock className="size-3.5" />
            <span className="text-[12px] font-medium">48h passed</span>
          </motion.div>
        </div>
        <motion.svg {...appear(4, inView)} width="34" height="40" viewBox="0 0 34 40" aria-hidden>
          <path d="M2 8h20a10 10 0 0 1 0 24H2z" className="fill-ok-soft stroke-ok" strokeWidth="1.5" />
          <circle cx="29" cy="20" r="3" className="fill-ok-soft stroke-ok" strokeWidth="1.5" />
        </motion.svg>
        <motion.div
          {...appear(5, inView)}
          className="flex size-11 items-center justify-center rounded-full bg-ok text-white shadow-md"
        >
          <Check className="size-5" strokeWidth={3} />
        </motion.div>
      </div>
    </Frame>
  )
}

export function PublishArt() {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  return (
    <Frame>
      <div ref={ref} className="flex items-center gap-4">
        <div className="space-y-1.5">
          {['index.html', 'app.4b9d.js', 'style.7c1e.css'].map((f, i) => (
            <motion.div key={f} {...appear(i, inView)} className="flex w-32 items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1.5 font-mono text-[11px] shadow-xs">
              <FileCode2 className="size-3.5 text-fg-subtle" />
              {f}
            </motion.div>
          ))}
        </div>
        <motion.div {...appear(3, inView)} className="h-px w-8 bg-gradient-to-r from-line-strong to-brand" />
        <motion.div {...appear(4, inView)} className="rounded-xl border border-brand-line bg-surface p-3 shadow-md">
          <p className="font-mono text-[11px] text-fg-subtle">container</p>
          <p className="font-mono text-[13px] font-semibold text-brand">1.2.455.tape</p>
          <p className="mt-1.5 font-mono text-[10.5px] text-fg-muted">sha256 0xdd38…31be</p>
          <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-[10.5px] font-medium text-ok">
            <ShieldCheck className="size-3" /> release v1
          </p>
        </motion.div>
      </div>
    </Frame>
  )
}

export function VerifyArt() {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  return (
    <Frame>
      <div ref={ref} className="grid w-60 gap-2">
        <motion.div {...appear(0, inView)} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 shadow-xs">
          <Wallet className="size-4 text-fg-muted" />
          <span className="flex-1 text-[12px] font-medium">Sign request</span>
          <span className="font-mono text-[10.5px] text-fg-subtle">held</span>
        </motion.div>
        <motion.div {...appear(1, inView)} className="flex items-center gap-2 rounded-lg border border-ok-line bg-ok-soft px-3 py-2 text-ok">
          <ShieldCheck className="size-4" />
          <span className="flex-1 text-[12px] font-medium">Official domain: matches v1</span>
          <Check className="size-3.5" strokeWidth={2.5} />
        </motion.div>
        <motion.div {...appear(2, inView)} className="flex items-center gap-2 rounded-lg border border-bad-line bg-bad-soft px-3 py-2 text-bad">
          <Ban className="size-4" />
          <span className="flex-1 text-[12px] font-medium">Hijacked domain: blocked</span>
        </motion.div>
      </div>
    </Frame>
  )
}
