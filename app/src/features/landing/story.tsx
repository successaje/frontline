import { Ban, Check, Clock, FileCode2, Fingerprint, Lock, ShieldCheck, Wallet } from 'lucide-react'
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react'
import { useRef, useState, type ReactNode } from 'react'
import { LogoMark } from '@/components/brand/logo'
import { Identicon } from '@/components/ui/identity'
import { EASE_OUT } from '@/components/ui/motion'
import { Container, Eyebrow } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

const STEPS = [
  {
    key: 'approve',
    title: 'Approve',
    lead: 'The circuit decides, not a key.',
    body: 'A release becomes official only when your TapeOut circuit says yes: by default two of three team keys, a 48-hour wait, and a guardian who can veto anything during it.',
  },
  {
    key: 'publish',
    title: 'Publish',
    lead: 'Every approved byte lives on X Layer.',
    body: 'The approved build is written into your circuit’s DeWEB container, chunk by chunk, each proven against the root the circuit approved. Nothing else can be written there.',
  },
  {
    key: 'verify',
    title: 'Verify',
    lead: 'The wallet checks before you sign.',
    body: 'On your normal domain, the wallet hashes every script the page runs and compares it with the approved release. A hijacked page is closed before a signature is asked for.',
  },
] as const

const enter = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.55, ease: EASE_OUT, delay: 0.08 + i * 0.09 },
})

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[28px] border border-line bg-surface-sunken/60 bg-[radial-gradient(120%_80%_at_50%_0%,color-mix(in_oklch,var(--brand)_10%,transparent),transparent_60%)] p-8">
      <div aria-hidden className="bg-grid mask-radial absolute inset-0 opacity-60" />
      <div className="relative w-full max-w-md">{children}</div>
    </div>
  )
}

function ApproveVisual() {
  const signers = [
    ['Alice', '0xa11ce', true],
    ['Bob', '0xb0b', true],
    ['Carol', '0xca201', false],
  ] as const
  return (
    <Panel>
      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-5">
        <div className="space-y-2">
          {signers.map(([n, a, ok], i) => (
            <motion.div
              key={n}
              {...enter(i)}
              className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 shadow-sm"
            >
              <Identicon value={a} size={22} />
              <span className="flex-1 text-[13.5px] font-medium">{n}</span>
              {ok ? (
                <span className="flex size-5 items-center justify-center rounded-full bg-ok text-white">
                  <Check className="size-3" strokeWidth={3.5} />
                </span>
              ) : (
                <span className="size-5 rounded-full border border-dashed border-line-strong" />
              )}
            </motion.div>
          ))}
          <motion.div
            {...enter(3)}
            className="flex items-center gap-2.5 rounded-xl border border-warn-line bg-warn-soft px-3 py-2.5 text-warn"
          >
            <Clock className="size-[18px]" />
            <span className="flex-1 text-[13.5px] font-medium">48 hours passed</span>
            <Check className="size-4" strokeWidth={3} />
          </motion.div>
          <motion.div
            {...enter(4)}
            className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-fg-muted"
          >
            <Ban className="size-[18px]" />
            <span className="flex-1 text-[13.5px]">No guardian veto</span>
          </motion.div>
        </div>
        <motion.svg {...enter(5)} width="40" height="48" viewBox="0 0 40 48" aria-hidden className="text-ok">
          <path
            d="M3 8h22a14 14 0 0 1 0 32H3z"
            fill="currentColor"
            fillOpacity="0.12"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <circle cx="35" cy="24" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </motion.svg>
        <motion.div
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 16, delay: 0.7 }}
          className="flex size-14 items-center justify-center rounded-2xl bg-ok text-white shadow-[0_0_40px_-6px_var(--ok)]"
        >
          <Check className="size-7" strokeWidth={3} />
        </motion.div>
      </div>
      <motion.p {...enter(6)} className="mt-6 text-center font-mono text-[12px] text-fg-subtle">
        eval(policy, 0b01011) = 1 · approved
      </motion.p>
    </Panel>
  )
}

function PublishVisual() {
  const files = ['index.html', 'assets/app.4b9d.js', 'assets/style.7c1e.css', 'frontline/releases/2.json']
  return (
    <Panel>
      <div className="grid grid-cols-[1fr_auto] items-center gap-6">
        <div className="space-y-2">
          {files.map((f, i) => (
            <motion.div
              key={f}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, ease: EASE_OUT, delay: 0.1 + i * 0.1 }}
              className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[12px] shadow-sm"
            >
              <FileCode2 className="size-3.5 text-fg-subtle" />
              <span className="flex-1 truncate">{f}</span>
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 + i * 0.15 }}
              >
                <Check className="size-3.5 text-ok" strokeWidth={3} />
              </motion.span>
            </motion.div>
          ))}
        </div>
        <motion.div
          {...enter(4)}
          className="relative w-44 rounded-2xl border border-brand-line bg-surface p-4 shadow-lg"
        >
          <div className="absolute -top-px right-6 left-6 h-px bg-gradient-to-r from-transparent via-brand to-transparent" />
          <div className="flex items-center gap-2">
            <LogoMark className="size-5" title="" />
            <span className="font-mono text-[12px] text-fg-subtle">container</span>
          </div>
          <p className="mt-2 font-mono text-[14px] font-semibold text-brand">1.2.455.tape</p>
          <div className="mt-3 space-y-1 font-mono text-[10.5px] text-fg-subtle">
            <p>root 0xdede…9501</p>
            <p>4 files · 6 chunks</p>
          </div>
          <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-[11px] font-medium text-ok">
            <Lock className="size-3" /> circuit-only writes
          </div>
        </motion.div>
      </div>
    </Panel>
  )
}

function VerifyVisual() {
  const checks = [
    'Release v2 read from 2 operators',
    'index.html matches',
    'Every script matches',
    'No unapproved code',
  ]
  return (
    <Panel>
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-lg">
        <div className="flex items-center gap-2 border-b border-line bg-surface-sunken px-3 py-2">
          <div className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-2 rounded-full bg-line-strong" />
            ))}
          </div>
          <span className="flex flex-1 items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-fg-muted">
            <Lock className="size-3" /> app.demoswap.xyz
          </span>
          <ShieldCheck className="size-4 text-ok" />
        </div>
        <div className="space-y-1.5 p-4">
          {checks.map((c, i) => (
            <motion.div key={c} {...enter(i)} className="flex items-center gap-2 text-[13px]">
              <Fingerprint className="size-3.5 text-fg-subtle" />
              <span className="flex-1">{c}</span>
              <Check className="size-3.5 text-ok" strokeWidth={3} />
            </motion.div>
          ))}
        </div>
      </div>
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22, delay: 0.55 }}
        className="relative -mt-3 ml-auto w-64 rounded-2xl border border-line bg-surface-raised p-3.5 shadow-xl"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Wallet className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold">Confirm swap</p>
            <p className="truncate text-[11.5px] text-ok">Verified release v2 · 1.2.455.tape</p>
          </div>
        </div>
      </motion.div>
    </Panel>
  )
}

const VISUALS = [ApproveVisual, PublishVisual, VerifyVisual]

/** "How it works": the visual stays pinned while the three steps play out with the scroll. */
export function Story() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const [step, setStep] = useState(0)
  useMotionValueEvent(scrollYProgress, 'change', (p) => setStep(Math.min(2, Math.floor(p * 3))))
  const Visual = VISUALS[step]!

  return (
    <section ref={ref} id="how-it-works" className="relative lg:h-[300vh]">
      {/* phones: the three steps stacked, each with its own picture */}
      <Container className="py-24 lg:hidden">
        <Eyebrow>How it works</Eyebrow>
        <h2 className="text-gradient mt-4 text-title font-semibold">
          Three steps between a hijacker and your users
        </h2>
        <ol className="mt-10 space-y-12">
          {STEPS.map((s, i) => {
            const V = VISUALS[i]!
            return (
              <li key={s.key}>
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-[12px] text-brand">0{i + 1}</span>
                  <h3 className="text-[19px] font-semibold">{s.title}</h3>
                  <span className="text-[15px] text-fg-muted">{s.lead}</span>
                </div>
                <p className="mt-2 pl-8 text-[15px] leading-relaxed text-fg-muted">{s.body}</p>
                <div className="mt-6 h-[380px]">
                  <V />
                </div>
              </li>
            )
          })}
        </ol>
      </Container>
      <div className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:items-center">
        <Container className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <Eyebrow>How it works</Eyebrow>
            <h2 className="text-gradient mt-4 text-title font-semibold">
              Three steps between a hijacker and your users
            </h2>
            <ol className="mt-10 space-y-3">
              {STEPS.map((s, i) => {
                const active = i === step
                return (
                  <li
                    key={s.key}
                    className={cn(
                      'relative overflow-hidden rounded-2xl border p-5 transition-[border-color,background-color] duration-500',
                      active ? 'border-line-strong bg-surface/70' : 'border-transparent',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="story-bar"
                        className="absolute top-0 bottom-0 left-0 w-0.5 bg-gradient-to-b from-brand to-signal-hi"
                        transition={{ type: 'spring', stiffness: 400, damping: 40 }}
                      />
                    )}
                    <div className="flex items-baseline gap-3">
                      <span
                        className={cn(
                          'font-mono text-[12px] transition-colors',
                          active ? 'text-brand' : 'text-fg-subtle',
                        )}
                      >
                        0{i + 1}
                      </span>
                      <h3
                        className={cn(
                          'text-[19px] font-semibold transition-colors',
                          active ? 'text-fg' : 'text-fg-subtle',
                        )}
                      >
                        {s.title}
                      </h3>
                      <span
                        className={cn(
                          'text-[15px] transition-colors',
                          active ? 'text-fg-muted' : 'text-fg-subtle/70',
                        )}
                      >
                        {s.lead}
                      </span>
                    </div>
                    <AnimatePresence initial={false}>
                      {active && (
                        <motion.p
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.4, ease: EASE_OUT }}
                          className="overflow-hidden pl-8 text-[15px] leading-relaxed text-fg-muted"
                        >
                          <span className="block pt-2">{s.body}</span>
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </li>
                )
              })}
            </ol>
          </div>
          <div className="h-[520px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, scale: 0.97, filter: 'blur(8px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 1.02, filter: 'blur(6px)' }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="h-full"
              >
                <Visual />
              </motion.div>
            </AnimatePresence>
          </div>
        </Container>
      </div>
    </section>
  )
}
