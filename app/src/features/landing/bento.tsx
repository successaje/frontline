import { compilePolicy } from '@core/policy.mjs'
import { Boxes, Braces, Check, Gavel, Radar, Server, ShieldCheck } from 'lucide-react'
import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NumberTicker, Reveal, RevealGroup, RevealItem } from '@/components/ui/motion'
import { Container, Eyebrow } from '@/components/ui/primitives'
import { OperatorMark } from '@/components/brand/ecosystem'
import { CircuitDiagram } from '@/features/circuit/circuit-diagram'
import { inputLabels } from '@/features/circuit/circuit-panels'
import { toCircuit } from '@/lib/circuit'
import { cn } from '@/lib/utils'

function useTicker(ms: number) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref)
  const reduce = useReducedMotion()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!inView || reduce) return
    const t = setInterval(() => setN((x) => x + 1), ms)
    return () => clearInterval(t)
  }, [inView, reduce, ms])
  return { ref, n }
}

function Tile({
  className,
  title,
  body,
  children,
  icon,
}: {
  className?: string
  title: string
  body: string
  children: ReactNode
  icon: ReactNode
}) {
  return (
    <RevealItem
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-[24px] border border-line bg-surface/50 transition-colors duration-500 hover:border-line-strong',
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_0%,color-mix(in_oklch,var(--brand)_10%,transparent),transparent)] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
      />
      <div className="relative min-h-0 flex-1 p-6 pb-0">{children}</div>
      <div className="relative p-6">
        <p className="flex items-center gap-2 text-[15px] font-semibold [&_svg]:size-4 [&_svg]:text-brand">
          {icon}
          {title}
        </p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-fg-muted">{body}</p>
      </div>
    </RevealItem>
  )
}

const hex = (n: number) =>
  '0x' +
  ((n * 2654435761) >>> 0).toString(16).padStart(8, '0') +
  '…' +
  ((n * 40503) & 0xffff).toString(16).padStart(4, '0')

function Operators() {
  const { ref, n } = useTicker(2400)
  const block = 77_213_406 + n * 2
  return (
    <div ref={ref} className="flex h-full flex-col justify-center gap-3">
      {['OKX', 'dRPC'].map((op, i) => (
        <motion.div
          key={op}
          layout
          className="flex items-center gap-3 rounded-xl border border-line bg-surface-sunken/80 px-4 py-3"
        >
          <span className="flex size-6 items-center justify-center rounded-md border border-line bg-surface">
            <OperatorMark name={op} className="size-3.5" />
          </span>
          <span className="w-12 text-[13px] font-medium">{op}</span>
          <span className="tabular font-mono text-[12px] text-fg-muted">#{block.toLocaleString('en')}</span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={n}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25, delay: i * 0.12 }}
              className="ml-auto font-mono text-[12px] text-fg-subtle"
            >
              {hex(block)}
            </motion.span>
          </AnimatePresence>
        </motion.div>
      ))}
      <div className="flex items-center justify-center gap-2 text-[12.5px] text-ok">
        <span className="h-px w-10 bg-gradient-to-r from-transparent to-ok" />
        <Check className="size-3.5" strokeWidth={3} /> byte-for-byte agreement
        <span className="h-px w-10 bg-gradient-to-l from-transparent to-ok" />
      </div>
    </div>
  )
}

const FEED = [
  { id: 41, text: 'release v12 · matches CI build', ok: true },
  { id: 42, text: 'add uploader 0x91…c0de', ok: true },
  { id: 43, text: 'release v13 · unknown manifest', ok: false },
  { id: 44, text: 'release v13 · matches CI build', ok: true },
  { id: 45, text: 'set delay to 72 hours', ok: true },
  { id: 46, text: 'rollback to v9 · not requested', ok: false },
]

function Watchtower() {
  const { ref, n } = useTicker(1900)
  const items = Array.from({ length: 4 }, (_, i) => FEED[(n + i) % FEED.length]!)
  return (
    <div ref={ref} className="mask-fade-b h-full space-y-1.5 overflow-hidden">
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((it, i) => (
          <motion.div
            key={`${it.id}-${n + i}`}
            layout
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className={cn(
              'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[12.5px]',
              it.ok ? 'border-line bg-surface-sunken/70' : 'border-bad-line bg-bad-soft',
            )}
          >
            <span className="font-mono text-fg-subtle">#{it.id}</span>
            <span className={cn('flex-1 truncate', !it.ok && 'text-bad')}>{it.text}</span>
            {it.ok ? (
              <Check className="size-3.5 text-ok" strokeWidth={3} />
            ) : (
              <span className="rounded border border-bad-line bg-bad-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-bad">
                VETO
              </span>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function Veto() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="relative">
        <span aria-hidden className="absolute inset-0 animate-ping rounded-2xl bg-bad/25" />
        <div className="relative flex items-center gap-2 rounded-2xl border border-bad-line bg-bad-soft px-5 py-3.5 text-[15px] font-semibold text-bad shadow-[0_0_40px_-8px_var(--bad)]">
          <Gavel className="size-5" /> Veto as guardian
        </div>
      </div>
    </div>
  )
}

function Container3D() {
  const files = ['index.html', 'app.4b9d.js', 'style.7c1e.css']
  return (
    <div className="flex h-full items-center justify-center [perspective:900px]">
      <div className="relative h-40 w-52 [transform:rotateX(55deg)_rotateZ(-38deg)] [transform-style:preserve-3d]">
        {files.map((f, i) => (
          <motion.div
            key={f}
            initial={{ opacity: 0, translateZ: 0 }}
            whileInView={{ opacity: 1, translateZ: 18 + i * 26 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.15 * i, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 flex items-end rounded-xl border border-brand-line/70 bg-[linear-gradient(135deg,color-mix(in_oklch,var(--brand)_22%,transparent),transparent)] p-3 font-mono text-[11px] text-fg-muted shadow-lg backdrop-blur-sm"
          >
            {f}
          </motion.div>
        ))}
        <div className="absolute inset-0 rounded-xl border border-dashed border-line-strong" />
      </div>
    </div>
  )
}

function MiniCircuit() {
  const c = useMemo(() => {
    const p = compilePolicy({ signers: 3, threshold: 2 })
    return toCircuit(p.netlist, p.nIn)
  }, [])
  const { ref, n } = useTicker(1600)
  const scenarios = [
    [1, 1, 0, 1, 0],
    [1, 0, 0, 1, 0],
    [1, 1, 1, 0, 0],
    [1, 1, 0, 1, 1],
  ]
  return (
    <div ref={ref} className="-mx-2 opacity-90">
      <CircuitDiagram
        circuit={c}
        inputs={scenarios[n % scenarios.length]!}
        labels={inputLabels(['Alice', 'Bob', 'Carol'])}
        className="[&_svg]:min-w-0"
      />
    </div>
  )
}

function Sdk() {
  return (
    <pre className="dark h-full overflow-hidden rounded-xl border border-line bg-[oklch(0.11_0.01_268)] p-4 font-mono text-[12px] leading-relaxed text-[oklch(0.85_0.01_268)]">
      <code>
        <span className="text-[oklch(0.72_0.12_300)]">const</span> release ={' '}
        <span className="text-[oklch(0.72_0.12_300)]">await</span>{' '}
        <span className="text-[oklch(0.8_0.12_200)]">resolveRelease</span>(rpc, net, name){'\n'}
        <span className="text-[oklch(0.72_0.12_300)]">const</span> {'{'} ok {'}'} ={' '}
        <span className="text-[oklch(0.8_0.12_200)]">compareResources</span>({'\n  '}release.manifest,
        observed){'\n'}
        <span className="text-[oklch(0.72_0.12_300)]">if</span> (!ok){' '}
        <span className="text-[oklch(0.8_0.12_200)]">blockSigning</span>()
        <span className="text-fg-subtle">{'  '}// before any prompt</span>
      </code>
    </pre>
  )
}

export function Bento() {
  return (
    <section className="relative">
      <Container className="py-28">
        <Reveal className="max-w-2xl">
          <Eyebrow>Built for the worst day</Eyebrow>
          <h2 className="text-gradient mt-4 text-title font-semibold">
            Everything a release needs to be trusted
          </h2>
          <p className="mt-4 text-[17px] text-fg-muted">
            Each piece is small, open and checkable, so security doesn’t depend on taking anyone’s word for
            it.
          </p>
        </Reveal>
        <RevealGroup
          className="mt-14 grid auto-rows-[minmax(300px,auto)] gap-4 md:grid-cols-6"
          stagger={0.08}
        >
          <Tile
            className="md:col-span-4"
            icon={<ShieldCheck />}
            title="Readable rules"
            body="The release rule is a 19-gate circuit, checked on every input. Watch it decide: one approval blocks, two after the delay approve, a veto always blocks."
          >
            <MiniCircuit />
          </Tile>
          <Tile
            className="md:col-span-2"
            icon={<Gavel />}
            title="A veto that always wins"
            body="A guardian can stop any proposal during its delay, even a unanimous one."
          >
            <Veto />
          </Tile>
          <Tile
            className="md:col-span-2"
            icon={<Server />}
            title="No single source of truth"
            body="Every read needs two independent RPC operators to agree at the same block."
          >
            <Operators />
          </Tile>
          <Tile
            className="md:col-span-2"
            icon={<Radar />}
            title="A watchtower on duty"
            body="Unknown builds are flagged during the delay and vetoed before they can ship."
          >
            <Watchtower />
          </Tile>
          <Tile
            className="md:col-span-2"
            icon={<Boxes />}
            title="Every byte on X Layer"
            body="Approved releases live in your circuit’s DeWEB container and survive your domain."
          >
            <Container3D />
          </Tile>
          <Tile
            className="md:col-span-3"
            icon={<Braces />}
            title="One check for every wallet"
            body="A zero-dependency verifier that wallets run before showing a signature request."
          >
            <Sdk />
          </Tile>
          <Tile
            className="md:col-span-3"
            icon={<Check />}
            title="Proven against mainnet"
            body="Contracts tested on a fork of X Layer with the real TapeOut processor, container and site store."
          >
            <div className="grid h-full grid-cols-2 gap-3 pb-2">
              {[
                ['19', 'NAND gates in the default rule'],
                ['32/32', 'inputs checked exhaustively'],
                ['221k', 'gas per circuit-approved release'],
                ['0', 'changes to your contracts'],
              ].map(([v, l]) => (
                <div key={l} className="rounded-xl border border-line bg-surface-sunken/70 p-4">
                  <p className="tabular text-[28px] font-semibold tracking-tight">{v}</p>
                  <p className="mt-1 text-[12.5px] text-fg-muted">{l}</p>
                </div>
              ))}
            </div>
          </Tile>
        </RevealGroup>
      </Container>
    </section>
  )
}

export function Stats() {
  const items: [number, string, (n: number) => string][] = [
    [2, 'independent RPC operators must agree', (n) => String(Math.round(n))],
    [48, 'hours for a guardian to act', (n) => `${Math.round(n)}h`],
    [100, 'of the served code compared', (n) => `${Math.round(n)}%`],
    [1, 'click to the verified copy on DeWEB', (n) => String(Math.round(n))],
  ]
  return (
    <section className="border-y border-line bg-surface/30">
      <Container className="grid grid-cols-2 divide-line py-14 md:grid-cols-4 md:divide-x">
        {items.map(([v, l, f]) => (
          <div key={l} className="px-6 py-4 text-center">
            <p className="text-gradient text-[44px] font-semibold tracking-[-0.04em]">
              <NumberTicker value={v} format={f} />
            </p>
            <p className="mt-1 text-[13.5px] text-fg-muted">{l}</p>
          </div>
        ))}
      </Container>
    </section>
  )
}
