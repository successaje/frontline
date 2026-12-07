import { ArrowRight, Check, Cpu, Globe, KeyRound, Radar, Server, ShieldCheck, Wallet, X } from 'lucide-react'
import { Link } from 'react-router'
import { GitHubIcon } from '@/components/brand/icons'
import { REPO } from '@/components/layout/site-shell'
import { Button } from '@/components/ui/button'
import { Reveal, RevealGroup, RevealItem } from '@/components/ui/motion'
import { Accordion } from '@/components/ui/overlays'
import { Badge, Card, Container, Eyebrow } from '@/components/ui/primitives'
import { Bento, Stats } from '@/features/landing/bento'
import { Emblem, Hero, ProductReveal, Statement } from '@/features/landing/hero'
import { SignalField } from '@/features/landing/signal-field'
import { Story } from '@/features/landing/story'
import { cn } from '@/lib/utils'

const ATTACKS: { attack: string; without: string; with: string; icon: typeof Globe }[] = [
  {
    attack: 'Registrar or DNS hijack',
    without: 'Users load the attacker’s site',
    with: 'Bytes don’t match the release: signing blocked',
    icon: Globe,
  },
  {
    attack: 'CDN or hosting compromise',
    without: 'Drainer served from the real domain',
    with: 'Unapproved script detected before signing',
    icon: Server,
  },
  {
    attack: 'Stolen deploy credentials',
    without: 'Malicious build goes live instantly',
    with: 'A release needs the circuit’s approval first',
    icon: Cpu,
  },
  {
    attack: 'One stolen team key',
    without: 'Full control of the frontend',
    with: 'Needs 2 of 3 keys, 48 hours, no veto',
    icon: KeyRound,
  },
  {
    attack: 'A lying RPC node',
    without: 'Fake answers look real',
    with: 'Two independent operators must agree',
    icon: Radar,
  },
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

function Attacks() {
  return (
    <section>
      <Container className="py-24">
        <Reveal className="max-w-2xl">
          <Eyebrow>Threat model</Eyebrow>
          <h2 className="text-gradient mt-4 text-title font-semibold">What it stops</h2>
          <p className="mt-4 text-[16px] text-fg-muted">
            Each of these has drained real users. Each now fails before the wallet asks for a signature.
          </p>
        </Reveal>
        <Reveal delay={0.05} className="mt-10 overflow-hidden rounded-xl border border-line">
          <div className="hidden grid-cols-[1.1fr_1fr_1.3fr] border-b border-line bg-surface-sunken px-5 py-3 text-[12px] font-medium text-fg-subtle md:grid">
            <span>Attack</span>
            <span>Today</span>
            <span>With Frontline</span>
          </div>
          <ul className="divide-y divide-line bg-surface">
            {ATTACKS.map((a) => (
              <li
                key={a.attack}
                className="grid gap-2 px-5 py-4 md:grid-cols-[1.1fr_1fr_1.3fr] md:items-center md:gap-4"
              >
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
            Honest limits: Frontline protects users whose wallet or browser runs the check, and a browser
            extension cannot be a perfect fence around page scripts. A check built into the wallet closes that
            gap, which is why the goal is OKX Wallet integration.{' '}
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
      points: [
        'Release console with approvals, delays and veto',
        'Watchtower that vetoes unknown builds',
        'CI check that your live domain matches',
      ],
      cta: { to: '/console', label: 'Open the console' },
    },
    {
      icon: Wallet,
      title: 'For wallets',
      body: 'Check the page before showing a signature request. One zero-dependency verifier, two independent RPC operators, fail-closed by default.',
      points: [
        'Drop-in verifier for X Layer',
        'Plain-language release rules for users',
        'Blocks the drainer, not the user',
      ],
      cta: { to: '/docs#wallets', label: 'Read the integration guide' },
    },
  ]
  return (
    <section className="border-t border-line">
      <Container className="grid gap-6 py-24 md:grid-cols-2">
        {cards.map((c, i) => (
          <Reveal key={c.title} delay={i * 0.08}>
            <Card className="border-gradient flex h-full flex-col rounded-[24px] bg-surface/50 p-8">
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
      features: [
        'DeWEB hosting of every release',
        'Hosted watchtower with alerts and veto',
        'CI checks of your live domain',
        'Pinned in partner wallets',
      ],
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
    <section className="border-t border-line" id="pricing">
      <Container className="py-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <Eyebrow>Pricing</Eyebrow>
          <h2 className="text-gradient mt-4 text-title font-semibold">
            Free to run. Paid to have it run for you.
          </h2>
        </Reveal>
        <RevealGroup className="mt-12 grid gap-5 lg:grid-cols-3">
          {tiers.map((t) => (
            <RevealItem key={t.name}>
              <Card
                className={cn(
                  'relative flex h-full flex-col rounded-[24px] bg-surface/50 p-8',
                  t.featured && 'border-beam glow-brand border-brand-line',
                )}
              >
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
          <h2 className="text-gradient mt-4 text-title font-semibold">Questions teams ask first</h2>
          <p className="mt-4 text-[15px] text-fg-muted">
            Something else?{' '}
            <a
              href={`${REPO}/issues`}
              target="_blank"
              rel="noreferrer"
              className="text-fg underline underline-offset-2"
            >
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
    <section className="relative isolate overflow-hidden border-t border-line">
      <SignalField
        className="absolute inset-0 -z-20 opacity-80"
        hub={{ x: 0.5, y: 0.34 }}
        ring={58}
        density={0.7}
        seed={21}
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(55%_45%_at_50%_70%,color-mix(in_oklch,var(--stage)_92%,transparent)_30%,transparent)]"
      />
      <div className="pointer-events-none absolute top-[34%] left-1/2 -z-10 -translate-x-1/2 -translate-y-1/2">
        <Emblem size={80} />
      </div>
      <Container className="flex min-h-[640px] flex-col items-center justify-end pb-24 text-center">
        <Reveal>
          <h2 className="text-gradient mx-auto max-w-3xl text-title font-semibold">
            Make your next release the last one an attacker can fake.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-[17px] text-fg-muted">
            Design your rule, publish through the circuit, and let the wallet do the checking.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="glow-brand h-12 rounded-full px-6 text-[15px]">
              <Link to="/designer">
                Design your rule <ArrowRight />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="h-12 rounded-full border-line bg-surface/70 px-6 text-[15px] backdrop-blur hover:bg-surface dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
            >
              <Link to="/check">Check a site</Link>
            </Button>
          </div>
        </Reveal>
      </Container>
    </section>
  )
}

export default function LandingPage() {
  return (
    <div className="overflow-x-clip">
      <title>Frontline: DeFi frontends that can’t be hijacked</title>
      <Hero />
      <ProductReveal />
      <Statement />
      <Story />
      <Bento />
      <Stats />
      <Attacks />
      <Audiences />
      <Pricing />
      <Faq />
      <FinalCta />
    </div>
  )
}
