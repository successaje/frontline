import { ArrowRight, ArrowUpRight, Check } from 'lucide-react'
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react'
import { useRef } from 'react'
import { Link } from 'react-router'
import { LogoMark } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { EASE_OUT } from '@/components/ui/motion'
import { Container } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { HijackDemo } from './hijack-demo'
import { SignalField } from './signal-field'

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 18, filter: 'blur(10px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: { duration: 0.9, ease: EASE_OUT, delay },
})

/** The gate-shield the signal field converges on. */
export function Emblem({ className, size = 96 }: { className?: string; size?: number }) {
  return (
    <div className={cn('relative', className)} style={{ width: size, height: size }}>
      <div
        aria-hidden
        className="absolute -inset-16 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)] blur-2xl"
      />
      <motion.div
        initial={{ scale: 0.6, opacity: 0, rotate: -8 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 160, damping: 16, delay: 0.1 }}
        className="relative flex size-full items-center justify-center rounded-[30%] border border-black/[0.07] bg-[linear-gradient(160deg,rgba(255,255,255,0.98),rgba(255,255,255,0.72)_60%)] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_20px_50px_-18px_rgba(30,50,120,0.35)] backdrop-blur-md dark:border-white/15 dark:bg-[linear-gradient(160deg,rgba(255,255,255,0.16),rgba(255,255,255,0.02)_60%)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_20px_60px_-20px_rgba(0,0,0,0.8)]"
      >
        <LogoMark className="size-1/2 drop-shadow-[0_0_18px_var(--glow)]" title="" />
      </motion.div>
    </div>
  )
}

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <SignalField className="absolute inset-0 -z-20" hub={{ x: 0.5, y: 0.3 }} ring={70} />
      <div className="pointer-events-none absolute top-[30%] left-1/2 -z-10 -translate-x-1/2 -translate-y-1/2">
        <Emblem />
      </div>
      {/* keep the copy legible over the field, and melt into the next section */}
      <div
        aria-hidden
        className="absolute inset-x-0 top-[40%] bottom-0 -z-10 bg-[radial-gradient(60%_60%_at_50%_42%,color-mix(in_oklch,var(--stage)_94%,transparent)_35%,transparent)]"
      />
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 -z-10 h-48 bg-gradient-to-b from-transparent to-stage"
      />

      <Container className="relative flex min-h-[100svh] flex-col items-center pt-[calc(30svh+128px)] pb-40 text-center">
        <motion.div {...rise(0.15)}>
          <Link
            to="/docs"
            className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 py-1 pr-3 pl-1 text-[13px] text-fg-muted shadow-xs backdrop-blur transition-colors hover:border-line-strong hover:text-fg dark:border-white/10 dark:bg-white/[0.04] dark:shadow-none dark:hover:border-white/20"
          >
            <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[11.5px] font-medium text-brand">
              X Layer
            </span>
            Release approvals as TapeOut circuits, sites on DeWEB
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </motion.div>
        <h1 className="mt-7 max-w-5xl text-display font-semibold">
          <motion.span {...rise(0.22)} className="text-gradient block">
            Frontends that can’t
          </motion.span>
          <motion.span {...rise(0.32)} className="text-gradient-brand block pb-2">
            be hijacked.
          </motion.span>
        </h1>
        <motion.p
          {...rise(0.42)}
          className="mt-6 max-w-2xl text-[17px] leading-relaxed text-fg-muted sm:text-[19px]"
        >
          Attackers drain DeFi users by taking over the website, not the contracts. Frontline makes every
          release prove an on-chain circuit approved it, and the wallet checks before anyone signs.
        </motion.p>
        <motion.div {...rise(0.52)} className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg" className="glow-brand h-12 rounded-full px-6 text-[15px]">
            <Link to="/check">
              Check a site <ArrowRight />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="secondary"
            className="h-12 rounded-full border-line bg-surface/70 px-6 text-[15px] backdrop-blur hover:bg-surface dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
          >
            <Link to="/designer">Design your rule</Link>
          </Button>
        </motion.div>
        <motion.ul
          {...rise(0.62)}
          className="mt-10 flex flex-wrap justify-center gap-x-7 gap-y-2 text-[13px] text-fg-subtle"
        >
          {[
            'Open source, MIT',
            'Tested against mainnet TapeOut contracts',
            'No change to your contracts',
          ].map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <Check className="size-3.5 text-ok" strokeWidth={2.5} /> {t}
            </li>
          ))}
        </motion.ul>
      </Container>
    </section>
  )
}

/** The product itself, tilting upright as it scrolls into view. */
export function ProductReveal() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'start 25%'] })
  const rotateX = useTransform(scrollYProgress, [0, 1], [26, 0])
  const scale = useTransform(scrollYProgress, [0, 1], [0.88, 1])
  const y = useTransform(scrollYProgress, [0, 1], [60, 0])
  return (
    <section ref={ref} className="relative -mt-28 pb-28 [perspective:1800px]">
      <Container className="max-w-5xl">
        <motion.div style={{ rotateX, scale, y, transformOrigin: '50% 0%' }} className="relative">
          <div
            aria-hidden
            className="absolute -inset-x-10 -top-10 bottom-10 -z-10 rounded-[48px] bg-[radial-gradient(60%_50%_at_50%_30%,var(--glow),transparent)] blur-3xl"
          />
          <div className="rounded-[26px] border border-line bg-surface/60 p-2 shadow-[0_40px_120px_-40px_rgba(30,50,120,0.35)] backdrop-blur dark:border-white/10 dark:bg-white/[0.03] dark:shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)]">
            <HijackDemo />
          </div>
        </motion.div>
        <p className="mt-5 text-center text-[13.5px] text-fg-subtle">
          The same domain serving two builds. Switch scenarios to see what Frontline checks, and what reaches
          the wallet.
        </p>
      </Container>
    </section>
  )
}

function Word({
  word,
  range,
  progress,
  still,
}: {
  word: string
  range: [number, number]
  progress: MotionValue<number>
  still: boolean
}) {
  const lit = useTransform(progress, range, [0.16, 1])
  const opacity = still ? 1 : lit
  return (
    <motion.span style={{ opacity }} className="inline-block whitespace-pre">
      {word}{' '}
    </motion.span>
  )
}

const STATEMENT =
  'The contracts were audited. The website wasn’t. Whoever takes the registrar, the DNS or the CDN decides what every user signs. Frontline moves that decision on chain, where one stolen key is not enough.'

/** A statement that lights up word by word as you read it. */
export function Statement() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 45%'] })
  const words = STATEMENT.split(' ')
  const still = !!useReducedMotion() // no scroll-linked dimming: the statement reads at full contrast
  return (
    <section className="relative">
      <Container className="max-w-5xl py-28 sm:py-36">
        <div
          ref={ref}
          className="text-[clamp(1.7rem,1rem+2.4vw,3rem)] leading-[1.15] font-medium tracking-[-0.03em]"
        >
          {words.map((w, i) => (
            <Word
              still={still}
              key={i}
              word={w}
              progress={scrollYProgress}
              range={[i / words.length, (i + 1.5) / words.length]}
            />
          ))}
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3">
          {[
            {
              date: 'Oct 31, 2026',
              title: 'Registrar-level DNS hijack',
              body: 'Users of Flap, Kintsu, Pickle Finance and others were sent to a drainer kit.',
              href: 'https://cryptobriefing.com/hackers-hijack-defi-websites-name-com/',
            },
            {
              date: 'April 2026',
              title: 'cow.fi domain hijacked',
              body: 'A phishing copy drained wallets that connected to it.',
              href: 'https://www.kucoin.com/zh-hant/blog/es-cow-swap-frontend-attack-explained-dns-hijacking-how-it-works-and-how-to-protect-your-wallet-in-defi',
            },
            {
              date: 'Three times',
              title: 'Curve, the same way',
              body: 'The contracts were never touched. The website was.',
              href: null,
            },
          ].map((it) => (
            <div key={it.title} className="group relative bg-stage p-6 transition-colors hover:bg-bg-subtle">
              <p className="flex items-center gap-2 font-mono text-[12px] text-bad">
                <span className="relative flex size-1.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-bad opacity-60" />
                  <span className="relative size-1.5 rounded-full bg-bad" />
                </span>
                {it.date}
              </p>
              <h3 className="mt-3 text-[16px] font-semibold">{it.title}</h3>
              <p className="mt-1.5 text-[14px] text-fg-muted">{it.body}</p>
              {it.href && (
                <a
                  href={it.href}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1 text-[12.5px] text-fg-subtle transition-colors hover:text-fg"
                >
                  Read the report <ArrowUpRight className="size-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}
