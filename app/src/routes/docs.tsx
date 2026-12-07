import { XLAYER_MAINNET } from '@core/config.mjs'
import { motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { XLayerMark } from '@/components/brand/ecosystem'
import { PageHeader } from '@/components/layout/page-header'
import { REPO } from '@/components/layout/site-shell'
import { Address, CopyButton } from '@/components/ui/identity'
import { Badge, Container } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

const SECTIONS = [
  ['overview', 'Overview'],
  ['how', 'How it works'],
  ['setup', 'Set up a gate'],
  ['releases', 'Publish a release'],
  ['cli', 'CLI'],
  ['wallets', 'Wallet integration'],
  ['extension', 'Browser extension'],
  ['security', 'Security model'],
  ['addresses', 'Addresses'],
] as const

function Code({ children, lang = 'bash' }: { children: string; lang?: string }) {
  return (
    <div className="group relative my-4 overflow-hidden rounded-lg border border-line bg-surface-sunken">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-[11px] text-fg-subtle">{lang}</span>
        <CopyButton value={children} label="Copy code" />
      </div>
      <pre
        tabIndex={0}
        aria-label={`${lang} example`}
        className="overflow-x-auto px-4 py-3 text-[12.5px] leading-relaxed outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
      >
        <code>{children}</code>
      </pre>
    </div>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 border-b border-line py-10 first:pt-0 last:border-0">
      <h2 className="group flex items-center gap-2 text-2xl font-semibold tracking-tight">
        {title}
        <Link
          to={{ hash: id }}
          replace
          preventScrollReset
          className="text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100"
          aria-label={`Link to ${title}`}
        >
          #
        </Link>
      </h2>
      <div className="prose-frontline mt-4 space-y-4 text-[15px] leading-relaxed text-fg-muted [&_a]:text-brand [&_a]:underline [&_a]:decoration-brand/40 [&_a]:underline-offset-2 hover:[&_a]:decoration-brand [&_code]:rounded [&_code]:bg-surface-sunken [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[13px] [&_code]:text-fg [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_strong]:text-fg [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  )
}

function useScrollSpy(ids: readonly string[]) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-80px 0px -65% 0px' },
    )
    ids.forEach((id) => {
      const el = document.getElementById(id)
      if (el) obs.observe(el)
    })
    return () => obs.disconnect()
  }, [ids])
  return active
}

/**
 * Section links go through the router (`/docs#setup`, or `/#/docs#setup` in a hash-routed DeWEB
 * build), so the browser never scrolls on its own: follow the router's hash instead.
 */
function useScrollToHash() {
  const { hash } = useLocation()
  useEffect(() => {
    const el = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null
    el?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }, [hash])
}

export default function Docs() {
  useScrollToHash()
  const active = useScrollSpy(SECTIONS.map(([id]) => id))
  return (
    <>
      <title>Docs · Frontline</title>
      <PageHeader
        eyebrow="Documentation"
        title="Frontline docs"
        description="How releases are approved, published and verified, and how to run each piece yourself."
      />
      <Container className="grid gap-10 py-10 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="On this page" className="hidden lg:block">
          <ul className="sticky top-24 space-y-0.5 border-l border-line">
            {SECTIONS.map(([id, label]) => (
              <li key={id} className="relative">
                {active === id && (
                  <motion.span
                    layoutId="toc"
                    className="absolute top-0 bottom-0 -left-px w-0.5 bg-brand"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <Link
                  to={{ hash: id }}
                  replace
                  preventScrollReset
                  aria-current={active === id ? 'location' : undefined}
                  className={cn(
                    'block py-1.5 pl-4 text-[13.5px] transition-colors',
                    active === id ? 'font-medium text-fg' : 'text-fg-muted hover:text-fg',
                  )}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <article className="max-w-3xl min-w-0">
          <Section id="overview" title="Overview">
            <p>
              Frontline protects users from hijacked DeFi frontends. A protocol’s release rule is a{' '}
              <strong>TapeOut circuit</strong> on X Layer; a <strong>FrontlineGate</strong> holds that circuit
              and with it the only write access to the circuit’s <strong>DeWEB container</strong>. A release
              becomes official only when the circuit approves it, and wallets compare what a domain serves
              with that release before showing a signature request.
            </p>
            <p>
              Everything is open source: contracts, CLI, verifier, browser extension and this app (
              <a href={REPO}>successaje/frontline</a>).
            </p>
          </Section>

          <Section id="how" title="How it works">
            <ol>
              <li>
                <strong>Propose.</strong> A signer proposes{' '}
                <code>release(version, manifestSha256, uploadRoot)</code>. The manifest lists the SHA-256 of
                every file and inline script; the upload root is a Merkle root over every 24 KB chunk.
              </li>
              <li>
                <strong>Approve.</strong> Signers approve, on chain or with EIP-712 signatures relayed by
                anyone. A guardian may veto during the delay.
              </li>
              <li>
                <strong>Execute.</strong> Anyone can call <code>execute(id)</code>. The gate packs the facts
                into bits (one per signer, delay passed, vetoed) and calls the policy circuit’s{' '}
                <code>eval</code>. Only an output of 1 executes.
              </li>
              <li>
                <strong>Upload.</strong> Signers or uploaders write the approved chunks into the container.
                Each chunk carries a Merkle proof against the approved root, so nothing else can be written.
              </li>
              <li>
                <strong>Verify.</strong> The wallet resolves the domain’s on-chain name, reads the approved
                release at one block from two independent RPC operators, and hashes the page’s document,
                scripts, stylesheets and inline scripts.
              </li>
            </ol>
          </Section>

          <Section id="setup" title="Set up a gate">
            <p>
              Design a rule in the <Link to="/designer">policy designer</Link> (or with the CLI), then run the
              deploy script with your own keystore. It creates a processor, tapes out the circuit, opens and
              activates the container, creates the gate and hands it the circuit.
            </p>
            <Code>{`node cli/frontline.mjs policy --signers 3 --threshold 2 --out policies/2of3.json`}</Code>
            <Code>{`cd contracts
POLICY=../policies/2of3.json SIGNERS=0xA,0xB,0xC GUARDIANS=0xG DELAY=172800 \\
  forge script script/Deploy.s.sol --rpc-url xlayer --account <keystore> --broadcast`}</Code>
            <p>
              Costs on X Layer today: a 0.1 BEM processor fee, NAND transistors paid in BEM, a 0.0013 OKB
              tape-out fee, a 0.08 OKB container fee, and gas. Name activation is free on X Layer at the
              moment; the script reads the fee from chain.
            </p>
          </Section>

          <Section id="releases" title="Publish a release">
            <p>
              In the console, open your gate and choose <strong>New release</strong>: drop your build folder,
              review the diff against the live release, and propose. After approvals and the delay, execute,
              then upload from the Releases tab. The same flow from a terminal:
            </p>
            <Code>{`frontline build dist --name MyDEX --version 2 --origin https://app.mydex.xyz
frontline propose --gate 0xGATE --bundle .frontline/release-2.json
frontline approve --gate 0xGATE --id 4
frontline execute --gate 0xGATE --id 4
frontline upload  --gate 0xGATE --bundle .frontline/release-2.json`}</Code>
          </Section>

          <Section id="cli" title="CLI">
            <p>
              Signing commands read the key from <code>FRONTLINE_KEY</code>. Read-only commands need nothing.
            </p>
            <Code>{`frontline check-circuit --name 1.2.455.tape --onchain   # exhaustive check, confirmed by the processor
frontline status --gate 0xGATE                           # proposals, circuit inputs, verdicts
frontline verify --name 1.2.455.tape --url https://app.mydex.xyz   # CI: does the live domain match?
frontline watch  --gate 0xGATE --expect release-2.json --veto      # watchtower with a guardian key`}</Code>
          </Section>

          <Section id="wallets" title="Wallet integration">
            <p>
              The verifier is a zero-dependency module (<code>core/verify.mjs</code>) that runs in a wallet’s
              background context. Before showing a signature request for a pinned origin:
            </p>
            <Code lang="js">{`import { AgreementRpc } from './core/rpc.mjs'
import { XLAYER_MAINNET } from './core/config.mjs'
import { resolveRelease, compareResources } from './core/verify.mjs'

const rpc = new AgreementRpc({ nodes: XLAYER_MAINNET.nodes, minOperators: 2 })
const release = await resolveRelease(rpc, net, pinnedName)        // fails closed
const { ok, violations } = compareResources(release.manifest, observed)
if (!ok) blockSigning(violations)`}</Code>
            <ul>
              <li>Pins (origin to on-chain name) ship with the wallet. Never fetch them from a server.</li>
              <li>
                Hash the bytes the page actually executed: a wallet can do this natively, with no gap for page
                scripts.
              </li>
              <li>
                Show <code>release.policy.summary</code> so users can see the rule that protects them.
              </li>
            </ul>
          </Section>

          <Section id="extension" title="Browser extension">
            <p>
              Until wallets check natively, the extension holds signing requests on pinned sites, closes any
              tab whose code doesn’t match, and links to the verified DeWEB copy.
            </p>
            <Code>{`npm run build:ext:prod   # then chrome://extensions -> Developer mode -> Load unpacked -> extension/dist`}</Code>
          </Section>

          <Section id="security" title="Security model">
            <ul>
              <li>
                <strong>Stops</strong> registrar and DNS hijacks, CDN or hosting compromise, deploys with
                stolen CI credentials, a single stolen team key, and a lying RPC node.
              </li>
              <li>
                <strong>Fails closed</strong> when the release can’t be read, operators disagree, or the DeWEB
                store runs code that isn’t pinned.
              </li>
              <li>
                <strong>Trust root:</strong> the pin list. Whoever curates it decides which name governs which
                domain.
              </li>
              <li>
                <strong>Limits:</strong> page-world scripts can race an extension’s request hold (the
                extension also closes mismatched tabs; wallets close the gap); code built at runtime with{' '}
                <code>eval</code> from approved scripts isn’t covered; the TapeOut factory is still
                upgradeable.
              </li>
            </ul>
          </Section>

          <Section id="addresses" title="Addresses">
            <p className="flex items-center gap-2">
              <XLayerMark className="h-3 w-auto text-fg" title="" />X Layer mainnet (chain 196). TapeOut and DeWEB contracts:
            </p>
            <dl className="grid gap-x-6 gap-y-3 rounded-lg border border-line bg-surface p-4 text-[13px] sm:grid-cols-[auto_1fr]">
              {(
                [
                  ['Processor factory', XLAYER_MAINNET.tapeFactory],
                  ['Container opener', XLAYER_MAINNET.opener],
                  ['SiteRegistry', XLAYER_MAINNET.siteRegistry],
                  ['DomainBinding', XLAYER_MAINNET.domainBinding],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-fg-muted">{k}</dt>
                  <dd>
                    <Address value={v} explorer={XLAYER_MAINNET.explorer} avatar={false} full />
                  </dd>
                </div>
              ))}
              <dt className="text-fg-muted">FrontlineFactory</dt>
              <dd>
                <Badge tone="warn" size="sm">
                  Not yet deployed on mainnet
                </Badge>
              </dd>
            </dl>
          </Section>
        </article>
      </Container>
    </>
  )
}
