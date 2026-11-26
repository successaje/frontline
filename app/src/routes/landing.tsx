import { compilePolicy } from '@core/policy.mjs'
import { ArrowRight, ArrowUpRight, Check, Cpu, Globe, KeyRound, Radar, Server, ShieldCheck, Wallet, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { GitHubIcon } from '@/components/brand/icons'
import { REPO } from '@/components/layout/site-shell'
import { Button } from '@/components/ui/button'
import { EASE_OUT, Reveal, RevealGroup, RevealItem } from '@/components/ui/motion'
import { Accordion } from '@/components/ui/overlays'
import { Badge, Card, Container, Eyebrow } from '@/components/ui/primitives'
import { CircuitDiagram } from '@/features/circuit/circuit-diagram'
import { InputSwitches, RuleSummary, inputLabels, useReport } from '@/features/circuit/circuit-panels'
import { HijackDemo } from '@/features/landing/hijack-demo'
import { ApproveArt, PublishArt, VerifyArt } from '@/features/landing/steps'
import { toCircuit } from '@/lib/circuit'
import { cn } from '@/lib/utils'

const INCIDENTS = [
  {
    date: 'Oct 31, 2026',
    title: 'Registrar-level DNS hijack',
    body: 'Users of Flap, Kintsu, Pickle Finance and others were sent to sites loaded with the Step Drainer toolkit.',
    href: 'https://cryptobriefing.com/hackers-hijack-defi-websites-name-com/',
    source: 'cryptobriefing',
  },
  {
    date: 'April 2026',
    title: 'cow.fi domain hijacked',
    body: 'Users were redirected to a phishing site, where connected wallets were drained.',
    href: 'https://www.kucoin.com/zh-hant/blog/es-cow-swap-frontend-attack-explained-dns-hijacking-how-it-works-and-how-to-protect-your-wallet-in-defi',
    source: 'kucoin',
  },
  {
    date: 'Three times',
    title: 'Curve, hit the same way',
    body: 'The contracts were never touched. The website was.',
    href: null,
    source: null,
  },
]

const ATTACKS: { attack: string; without: string; with: string; icon: typeof Globe }[] = [
  { attack: 'Registrar or DNS hijack', without: 'Users load the attacker’s site', with: 'Bytes don’t match the release: signing blocked', icon: Globe },
  { attack: 'CDN or hosting compromise', without: 'Drainer served from the real domain', with: 'Unapproved script detected before signing', icon: Server },
  { attack: 'Stolen deploy credentials', without: 'Malicious build goes live instantly', with: 'A release needs the circuit’s approval first', icon: Cpu },
  { attack: 'One stolen team key', without: 'Full control of the frontend', with: 'Needs 2 of 3 keys, 48 hours, no veto', icon: KeyRound },
  { attack: 'A lying RPC node', without: 'Fake answers look real', with: 'Two independent operators must agree', icon: Radar },
]

const FAQ = [
  {
    q: 'Does Frontline change my smart contracts?',
    a: 'No. Frontline governs your frontend only. Your contracts, deployment and users’ funds are untouched; what changes is that the website people sign from must match a release your team approved on chain.',
  },
  {
    q: 'What is a TapeOut circuit, and why use one for approvals?',
    a: 'TapeOut stores circuits on X Layer as NAND netlists and evaluates them on chain. Your release rule (for example two of three keys plus a waiting period) is such a circuit, and FrontlineGate asks it before every action. Because the circuit is small, anyone can check it on every possible input and state exactly what it allows.',
  },
  {
    q: 'What happens to users who don’t run the check?',
    a: 'They are no better off than today. That is why the goal is a check built into the wallet itself: once OKX Wallet runs it, every OKX Wallet user on every pinned protocol is protected with nothing to install. Until then, the browser extension and the public site check are available to anyone.',
  },
  {
    q: 'Can a hijacker just pin my domain to their own circuit?',
    a: 'No. A domain is checked against the on-chain name it is pinned to, and pins ship with the wallet or extension. They are never fetched from a server, so the attacker would need to ship a new wallet release.',
  },
  {
    q: 'What if we need to ship an urgent fix?',
    a: 'The default rule lets all signers approve together to skip the waiting period, and the designer shows exactly when that path is available. A guardian veto still blocks it.',
  },
  {
    q: 'Where does the site live if our domain goes down?',
    a: 'Every approved release is stored byte for byte in your circuit’s X Layer DeWEB container. Users can open the verified copy through any TapeKit gateway, independent of your domain, DNS or hosting.',
  },
]

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="absolute inset-0 -z-10 bg-grid mask-fade-b opacity-70" />
      <Container className="grid items-center gap-14 pt-14 pb-20 sm:pt-20 lg:grid-cols-[1.02fr_1fr] lg:gap-12 lg:pt-24 lg:pb-28">
        <div>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE_OUT }}>
            <Link
              to="/docs"
              className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-[13px] text-fg-muted shadow-xs transition-colors hover:border-line-strong hover:text-fg"
            >
              <Badge tone="brand" size="sm">
                New
              </Badge>
              Built on TapeOut circuits and X Layer DeWEB
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.05 }}
            className="mt-6 text-display font-semibold"
          >
            DeFi frontends that can’t be <span className="text-brand">hijacked</span>.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.12 }}
            className="mt-6 max-w-xl text-[17px] leading-relaxed text-fg-muted sm:text-lg"
          >
            Attackers keep draining users by taking over the website, not the contracts. With Frontline, every release must be
            approved by an on-chain circuit, and the wallet checks it before anyone signs.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.2 }}
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Button asChild size="lg">
              <Link to="/check">
                Check a site <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/console">Protect your protocol</Link>
            </Button>
          </motion.div>
          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.35 }}
            className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-fg-muted"
          >
            {['Open source, MIT', 'Tested against mainnet TapeOut contracts', 'No change to your contracts'].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="size-3.5 text-ok" strokeWidth={2.5} /> {t}
              </li>
            ))}
          </motion.ul>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 1, ease: EASE_OUT, delay: 0.15 }}
        >
          <HijackDemo />
        </motion.div>
      </Container>
    </section>
  )
}

function Incidents() {
  return (
    <section className="border-y border-line bg-bg-subtle/60">
      <Container className="py-14">
        <Reveal className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <Eyebrow>The problem</Eyebrow>
            <h2 className="mt-2 text-2xl font-semibold sm:text-[28px]">The contracts were fine. The website wasn’t.</h2>
          </div>
          <p className="max-w-sm text-[14px] text-fg-muted">Whoever controls the domain controls what users sign. Audits don’t cover that.</p>
        </Reveal>
        <RevealGroup className="grid gap-4 md:grid-cols-3">
          {INCIDENTS.map((i) => (
            <RevealItem key={i.title}>
              <Card className="h-full p-5 transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong">
                <p className="font-mono text-[11.5px] text-bad">{i.date}</p>
                <h3 className="mt-2 text-[15px] font-semibold">{i.title}</h3>
                <p className="mt-1.5 text-[13.5px] text-fg-muted">{i.body}</p>
                {i.href && (
                  <a href={i.href} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-[12.5px] text-fg-subtle hover:text-fg">
                    Source: {i.source} <ArrowUpRight className="size-3.5" />
                  </a>
                )}
              </Card>
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </section>
  )
}

function HowItWorks() {
  const steps = [
    {
      n: '01',
      title: 'Approve',
      body: 'A release goes live only when your TapeOut circuit says yes. The default: two of three team keys, a 48-hour wait, and a guardian who can veto.',
      art: <ApproveArt />,
    },
    {
      n: '02',
      title: 'Publish',
      body: 'The approved build is written byte for byte into your circuit’s X Layer DeWEB container. Only the circuit can change it, so no single key can.',
      art: <PublishArt />,
    },
    {
      n: '03',
      title: 'Verify',
      body: 'Before a signature, the wallet hashes everything the domain served and compares it with the approved release. A mismatch never reaches the user.',
      art: <VerifyArt />,
    },
  ]
  return (
    <section id="how-it-works">
      <Container className="py-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">Stealing the domain is no longer enough</h2>
          <p className="mt-4 text-[16px] text-fg-muted">
            Frontline moves the decision about what your users run from your registrar account to an on-chain rule your whole team can
            read.
          </p>
        </Reveal>
        <RevealGroup className="mt-14 grid gap-6 lg:grid-cols-3" stagger={0.1}>
          {steps.map((s) => (
            <RevealItem key={s.n}>
              <div className="group h-full">
                {s.art}
                <div className="mt-5 flex items-baseline gap-3">
                  <span className="font-mono text-[12px] text-brand">{s.n}</span>
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                </div>
                <p className="mt-2 text-[14.5px] leading-relaxed text-fg-muted">{s.body}</p>
              </div>
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </section>
  )
}

function CircuitSection() {
  const compiled = useMemo(() => compilePolicy({ signers: 3, threshold: 2 }), [])
  const circuit = useMemo(() => toCircuit(compiled.netlist, compiled.nIn), [compiled])
  const report = useReport(circuit)
  const labels = inputLabels(['Alice', 'Bob', 'Carol'])
  const [inputs, setInputs] = useState([1, 0, 0, 1, 0])
  const toggle = (i: number) => setInputs((v) => v.map((b, j) => (j === i ? 1 - b : b)))
  return (
    <section className="border-y border-line bg-bg-subtle/60">
      <Container className="grid gap-12 py-24 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
        <Reveal>
          <Eyebrow>The rule is a circuit</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">Small enough to check on every input</h2>
          <p className="mt-4 text-[16px] leading-relaxed text-fg-muted">
            Your release rule is a 19-gate NAND circuit taped out on X Layer. FrontlineGate holds no logic of its own: it turns the
            facts into input bits and asks the circuit. Because the circuit is tiny, Frontline checks all 32 inputs and tells users
            exactly what it allows.
          </p>
          <Card className="mt-8 p-5">
            <RuleSummary report={report} compact />
          </Card>
          <Button asChild variant="link" className="mt-5">
            <Link to="/designer">
              Design your own rule <ArrowRight />
            </Link>
          </Button>
        </Reveal>
        <Reveal delay={0.1}>
          <Card className="overflow-hidden p-5">
            <p className="mb-4 text-[13px] text-fg-muted">Try it: one approval is not enough.</p>
            <InputSwitches labels={labels} inputs={inputs} onToggle={toggle} />
            <div className="mt-5 rounded-xl border border-line bg-bg-subtle bg-grid px-2 py-4">
              <CircuitDiagram circuit={circuit} inputs={inputs} labels={labels} onToggle={toggle} />
            </div>
          </Card>
        </Reveal>
      </Container>
    </section>
  )
}

function Attacks() {
  return (
    <section>
      <Container className="py-24">
        <Reveal className="max-w-2xl">
          <Eyebrow>Threat model</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">What it stops</h2>
          <p className="mt-4 text-[16px] text-fg-muted">Each of these has drained real users. Each now fails before the wallet asks for a signature.</p>
        </Reveal>
        <Reveal delay={0.05} className="mt-10 overflow-hidden rounded-xl border border-line">
          <div className="hidden grid-cols-[1.1fr_1fr_1.3fr] border-b border-line bg-surface-sunken px-5 py-3 text-[12px] font-medium text-fg-subtle md:grid">
            <span>Attack</span>
            <span>Today</span>
            <span>With Frontline</span>
          </div>
          <ul className="divide-y divide-line bg-surface">
            {ATTACKS.map((a) => (
              <li key={a.attack} className="grid gap-2 px-5 py-4 md:grid-cols-[1.1fr_1fr_1.3fr] md:items-center md:gap-4">
                <span className="flex items-center gap-2.5 text-[14px] font-medium">
                  <a.icon className="size-4 text-fg-subtle" /> {a.attack}
                </span>
                <span className="flex items-center gap-2 text-[13.5px] text-fg-muted">
                  <X className="size-3.5 shrink-0 text-bad" strokeWidth={2.5} /> {a.without}
                </span>
                <span className="flex items-center gap-2 text-[13.5px]">
                  <ShieldCheck className="size-4 shrink-0 text-ok" /> {a.with}
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mt-5 max-w-3xl text-[13px] text-fg-subtle">
            Honest limits: Frontline protects users whose wallet or browser runs the check, and a browser extension cannot be a perfect
            fence around page scripts. A check built into the wallet closes that gap, which is why the goal is OKX Wallet integration.{' '}
            <Link to="/docs#security" className="text-fg-muted underline underline-offset-2 hover:text-fg">
              Read the security model
            </Link>
          </p>
        </Reveal>
      </Container>
    </section>
  )
}

function Audiences() {
  const cards = [
    {
      icon: ShieldCheck,
      title: 'For protocols',
      body: 'Run every frontend release through a rule your team controls on chain. Keep a byte-exact copy of every release on DeWEB that survives your domain.',
      points: ['Release console with approvals, delays and veto', 'Watchtower that vetoes unknown builds', 'CI check that your live domain matches'],
      cta: { to: '/console', label: 'Open the console' },
    },
    {
      icon: Wallet,
      title: 'For wallets',
      body: 'Check the page before showing a signature request. One zero-dependency verifier, two independent RPC operators, fail-closed by default.',
      points: ['Drop-in verifier for X Layer', 'Plain-language release rules for users', 'Blocks the drainer, not the user'],
      cta: { to: '/docs#wallets', label: 'Read the integration guide' },
    },
  ]
  return (
    <section className="border-t border-line">
      <Container className="grid gap-6 py-24 md:grid-cols-2">
        {cards.map((c, i) => (
          <Reveal key={c.title} delay={i * 0.08}>
            <Card className="flex h-full flex-col p-7">
              <span className="flex size-10 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <c.icon className="size-5" />
              </span>
              <h3 className="mt-5 text-xl font-semibold">{c.title}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-fg-muted">{c.body}</p>
              <ul className="mt-5 space-y-2.5">
                {c.points.map((p) => (
                  <li key={p} className="flex items-center gap-2.5 text-[14px]">
                    <Check className="size-4 text-ok" strokeWidth={2.5} /> {p}
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-7">
                <Button asChild variant="secondary">
                  <Link to={c.cta.to}>
                    {c.cta.label} <ArrowRight />
                  </Link>
                </Button>
              </div>
            </Card>
          </Reveal>
        ))}
      </Container>
    </section>
  )
}

type Tier = {
  name: string
  price: string
  note: string
  body: string
  features: string[]
  cta: { label: string; to?: string; href?: string }
  featured?: boolean
}

function Pricing() {
  const tiers: Tier[] = [
    {
      name: 'Open source',
      price: 'Free',
      note: 'forever',
      body: 'Everything you need to run Frontline yourself.',
      features: ['Contracts, CLI and extension', 'Policy designer', 'Self-hosted watchtower'],
      cta: { href: REPO, label: 'View on GitHub' },
    },
    {
      name: 'Protocol',
      price: 'Monthly',
      note: 'per frontend',
      body: 'Frontline runs the operational side for your team.',
      features: ['DeWEB hosting of every release', 'Hosted watchtower with alerts and veto', 'CI checks of your live domain', 'Pinned in partner wallets'],
      cta: { to: '/console', label: 'Get started' },
      featured: true,
    },
    {
      name: 'Wallet partners',
      price: 'Custom',
      note: 'integration',
      body: 'Native verification for every user, nothing to install.',
      features: ['Verifier SDK and pin list', 'Shared incident response', 'Co-designed user prompts'],
      cta: { to: '/docs#wallets', label: 'Talk to us' },
    },
  ]
  return (
    <section className="border-t border-line bg-bg-subtle/60" id="pricing">
      <Container className="py-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>Pricing</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">Free to run. Paid to have it run for you.</h2>
        </Reveal>
        <RevealGroup className="mt-12 grid gap-5 lg:grid-cols-3">
          {tiers.map((t) => (
            <RevealItem key={t.name}>
              <Card className={cn('relative flex h-full flex-col p-7', t.featured && 'border-brand-line shadow-lg ring-1 ring-brand-line')}>
                {t.featured && (
                  <Badge tone="brand" size="sm" className="absolute top-6 right-6">
                    Most teams
                  </Badge>
                )}
                <h3 className="text-[15px] font-semibold">{t.name}</h3>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="text-3xl font-semibold tracking-tight">{t.price}</span>
                  <span className="text-[13px] text-fg-subtle">{t.note}</span>
                </p>
                <p className="mt-2 text-[14px] text-fg-muted">{t.body}</p>
                <ul className="mt-6 space-y-2.5">
                  {t.features.map((f) => (
                    <li key={f} className="flex items-center gap-2.5 text-[14px]">
                      <Check className="size-4 text-ok" strokeWidth={2.5} /> {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-8">
                  <Button asChild variant={t.featured ? 'primary' : 'secondary'} className="w-full">
                    {t.cta.href ? (
                      <a href={t.cta.href} target="_blank" rel="noreferrer">
                        <GitHubIcon /> {t.cta.label}
                      </a>
                    ) : (
                      <Link to={t.cta.to ?? '/'}>{t.cta.label}</Link>
                    )}
                  </Button>
                </div>
              </Card>
            </RevealItem>
          ))}
        </RevealGroup>
      </Container>
    </section>
  )
}

function Faq() {
  return (
    <section className="border-t border-line">
      <Container className="grid gap-10 py-24 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal>
          <Eyebrow>FAQ</Eyebrow>
          <h2 className="mt-3 text-3xl font-semibold">Questions teams ask first</h2>
          <p className="mt-4 text-[15px] text-fg-muted">
            Something else?{' '}
            <a href={`${REPO}/issues`} target="_blank" rel="noreferrer" className="text-fg underline underline-offset-2">
              Open an issue
            </a>
            .
          </p>
        </Reveal>
        <Reveal delay={0.05}>
          <Accordion items={FAQ} />
        </Reveal>
      </Container>
    </section>
  )
}

function FinalCta() {
  return (
    <section className="px-5 pb-24 sm:px-8">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-fg px-8 py-16 text-center text-fg-inverse sm:px-16">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,color-mix(in_oklch,var(--brand)_45%,transparent),transparent)]" />
        <div className="relative">
          <h2 className="text-3xl font-semibold sm:text-[40px] sm:leading-tight">Make your next release the last one an attacker can fake.</h2>
          <p className="mx-auto mt-4 max-w-xl text-[16px] opacity-75">Design your rule, publish through the circuit, and let the wallet do the checking.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="bg-brand text-white hover:bg-brand-hover">
              <Link to="/designer">
                Design your rule <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="text-fg-inverse/80 hover:bg-white/10 hover:text-fg-inverse">
              <Link to="/check">Check a site</Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}

export default function LandingPage() {
  return (
    <>
      <title>Frontline: DeFi frontends that can’t be hijacked</title>
      <Hero />
      <Incidents />
      <HowItWorks />
      <CircuitSection />
      <Attacks />
      <Audiences />
      <Pricing />
      <Faq />
      <FinalCta />
    </>
  )
}
