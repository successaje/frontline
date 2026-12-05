import { Check, FileCode2, Lock, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { LogoMark } from '@/components/brand/logo'
import { Segmented } from '@/components/ui/overlays'
import { cn } from '@/lib/utils'

type Mode = 'official' | 'hijacked'

const FILES = [
  { path: 'index.html', hash: '0x275c…07b8', changed: true },
  { path: 'assets/app.4b9d2a.js', hash: '0x9a1f…c3e0' },
  { path: 'assets/style.7c1e04.css', hash: '0x41d2…8b77' },
]

const spring = { type: 'spring', stiffness: 380, damping: 32 } as const

/** The product in one picture: same domain, two different builds, and what the wallet does. */
export function HijackDemo({ className }: { className?: string }) {
  const [mode, setMode] = useState<Mode>('official')
  const [auto, setAuto] = useState(true)
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.4 })
  const reduce = useReducedMotion()
  const bad = mode === 'hijacked'

  useEffect(() => {
    if (!auto || !inView || reduce) return
    const t = setInterval(() => setMode((m) => (m === 'official' ? 'hijacked' : 'official')), 4200)
    return () => clearInterval(t)
  }, [auto, inView, reduce])

  return (
    <div ref={ref} className={cn('relative', className)}>
      {/* glow */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -inset-10 -z-10 rounded-[48px] blur-3xl"
        animate={{
          background: bad
            ? 'radial-gradient(closest-side, var(--bad-soft), transparent)'
            : 'radial-gradient(closest-side, var(--brand-soft), transparent)',
        }}
        transition={{ duration: 0.8 }}
      />
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
        {/* browser chrome */}
        <div className="flex items-center gap-3 border-b border-line bg-surface-sunken px-4 py-2.5">
          <div className="flex gap-1.5" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-2.5 rounded-full bg-line-strong" />
            ))}
          </div>
          <div className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-[12.5px] text-fg-muted">
            <Lock className="size-3 shrink-0" />
            <span className="truncate font-mono">app.demoswap.xyz</span>
          </div>
          <motion.div
            layout
            className={cn(
              'flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 text-[12px] font-medium',
              bad ? 'border-bad-line bg-bad-soft text-bad' : 'border-ok-line bg-ok-soft text-ok',
            )}
          >
            {bad ? <ShieldAlert className="size-3.5" /> : <ShieldCheck className="size-3.5" />}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={mode}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
              >
                {bad ? 'Mismatch' : 'Verified'}
              </motion.span>
            </AnimatePresence>
          </motion.div>
        </div>

        <div className="grid gap-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          {/* the dapp */}
          <div className="relative min-w-0 border-b border-line p-5 sm:border-r sm:border-b-0">
            <p className="mb-3 text-[13px] font-semibold">DemoSwap</p>
            <div className="space-y-2">
              {[
                ['You pay', '1.0', 'OKB'],
                ['You receive', '41.82', 'USDT'],
              ].map(([l, v, t]) => (
                <div key={l} className="rounded-lg border border-line px-3 py-2">
                  <p className="text-[11px] text-fg-subtle">{l}</p>
                  <p className="tabular flex items-baseline justify-between font-mono text-lg">
                    {v} <span className="font-sans text-xs font-semibold text-fg">{t}</span>
                  </p>
                </div>
              ))}
              <div className="flex h-9 items-center justify-center rounded-lg bg-brand text-[13px] font-semibold text-brand-fg">
                Swap
              </div>
            </div>

            {/* wallet popup */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.98 }}
                transition={spring}
                className={cn(
                  'absolute inset-x-4 bottom-4 rounded-xl border p-3 shadow-lg backdrop-blur',
                  bad ? 'border-bad-line bg-surface-raised/95' : 'border-line bg-surface-raised/95',
                )}
              >
                {bad ? (
                  <div className="flex gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-bad-soft text-bad">
                      <X className="size-4" strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-bad">Signing blocked</p>
                      <p className="text-[12px] leading-snug text-fg-muted">
                        Page doesn’t match its approved release.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ok-soft text-ok">
                      <Check className="size-4" strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold">Confirm swap</p>
                      <p className="text-[12px] leading-snug text-fg-muted">
                        Verified release v1 of 1.2.455.tape
                      </p>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
            <div className="h-[76px]" aria-hidden />
          </div>

          {/* what frontline sees */}
          <div className="min-w-0 p-5">
            <div className="mb-3 flex items-center gap-2">
              <LogoMark className="size-4" />
              <p className="text-[13px] font-semibold">What Frontline checks</p>
            </div>
            <ul className="min-h-[150px] space-y-1.5">
              {FILES.map((f) => {
                const differs = bad && f.changed
                return (
                  <motion.li
                    layout
                    key={f.path}
                    className={cn(
                      'flex items-center gap-2 rounded-md border px-2.5 py-1.5 transition-colors duration-300',
                      differs ? 'border-bad-line bg-bad-soft' : 'border-line bg-surface-sunken',
                    )}
                  >
                    <FileCode2 className="size-3.5 shrink-0 text-fg-subtle" />
                    <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">{f.path}</span>
                    {differs ? (
                      <X className="size-3.5 shrink-0 text-bad" strokeWidth={2.5} />
                    ) : (
                      <Check className="size-3.5 shrink-0 text-ok" strokeWidth={2.5} />
                    )}
                  </motion.li>
                )
              })}
              <AnimatePresence initial={false}>
                {bad && (
                  <motion.li
                    layout
                    initial={{ opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -6 }}
                    transition={spring}
                    className="overflow-hidden"
                  >
                    <div className="flex items-center gap-2 rounded-md border border-bad-line bg-bad-soft px-2.5 py-1.5">
                      <FileCode2 className="size-3.5 shrink-0 text-bad" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-bad">
                        connect-helper.91ab3f.js
                      </span>
                      <span className="shrink-0 text-[10.5px] font-medium text-bad">not approved</span>
                    </div>
                  </motion.li>
                )}
              </AnimatePresence>
            </ul>
            <motion.div
              layout
              className="mt-4 rounded-lg border border-line bg-surface-sunken p-3 text-[12px] leading-relaxed text-fg-muted"
            >
              Approved by circuit <span className="font-mono text-fg">1.2.455.tape</span>: 2 of 3 signers
              after 48 hours. Read from X Layer at one block by two independent RPC operators.
            </motion.div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center">
        <Segmented<Mode>
          label="Scenario"
          value={mode}
          onChange={(m) => {
            setAuto(false)
            setMode(m)
          }}
          options={[
            { value: 'official', label: 'Official release', icon: <ShieldCheck /> },
            { value: 'hijacked', label: 'Domain hijacked', icon: <ShieldAlert /> },
          ]}
        />
      </div>
    </div>
  )
}
