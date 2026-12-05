import type { PolicyReport } from '@core/policy.mjs'
import {
  Check,
  ChevronRight,
  Clock,
  Download,
  FileCode2,
  Lightbulb,
  ShieldX,
  Terminal,
  User,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/identity'
import { Switch } from '@/components/ui/overlays'
import { NumberStepper } from '@/components/ui/stepper'
import { RuleSummary } from '@/features/circuit/circuit-panels'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LAMP, upstream, type Scene, type SceneNode } from './model'

/* ------------------------------------------------------------------ building blocks */

export function Section({
  title,
  action,
  children,
  className,
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('border-b border-line px-4 py-4 last:border-0', className)}>
      <div className="mb-3 flex h-5 items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-semibold tracking-wide text-fg-muted">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function Row({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        {hint && <div className="text-[11.5px] leading-snug text-fg-subtle">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Value({ v }: { v: number }) {
  return (
    <span
      className={cn(
        'tabular inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 font-mono text-[11px] font-semibold',
        v ? 'bg-ok-soft text-ok' : 'bg-bg-subtle text-fg-subtle',
      )}
    >
      {v}
    </span>
  )
}

export function NodeIcon({ node, n, className }: { node: SceneNode; n: number; className?: string }) {
  const cls = cn('size-3.5 shrink-0', className)
  if (node.kind === 'input') {
    const i = node.id - 2
    if (i === n) return <Clock className={cls} />
    if (i === n + 1) return <ShieldX className={cls} />
    return <User className={cls} />
  }
  if (node.kind === 'output') return <Lightbulb className={cls} />
  return (
    <svg viewBox="0 0 16 16" className={cls} aria-hidden>
      {node.kind === 'nand' ? (
        <path d="M2.5 3.5h5.5a4.5 4.5 0 0 1 0 9H2.5z" fill="none" stroke="currentColor" strokeWidth={1.4} />
      ) : (
        <path
          d="M3 3.5 11 8 3 12.5z"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
      )}
      <circle
        cx={node.kind === 'nand' ? 13.6 : 12.8}
        cy={8}
        r={1.6}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.3}
      />
    </svg>
  )
}

/** What each input bit means, in the words a release manager would use. */
export function inputMeaning(i: number, n: number, name: string) {
  if (i === n)
    return 'On once the proposal’s delay has passed. The gate contract sets the delay, 48 hours by default.'
  if (i === n + 1)
    return 'On if any guardian has vetoed the proposal. A veto should always block, whatever else is true.'
  return `On when ${name} has approved this release with their key, on chain or by signature.`
}

/* ------------------------------------------------------------------ rule */

export const PRESETS = [
  { value: '2-3', label: '2 of 3', n: 3, k: 2, hint: 'Small teams' },
  { value: '3-5', label: '3 of 5', n: 5, k: 3, hint: 'Most protocols' },
  { value: '2-2', label: '2 of 2', n: 2, k: 2, hint: 'Two founders' },
  { value: '4-7', label: '4 of 7', n: 7, k: 4, hint: 'Large councils' },
] as const

function Dots({ n, k, className }: { n: number; k: number; className?: string }) {
  return (
    <span className={cn('flex flex-wrap gap-1', className)} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={cn('size-1.5 rounded-full', i < k ? 'bg-brand' : 'bg-line-strong')} />
      ))}
    </span>
  )
}

export function RulePanel({
  n,
  k,
  fast,
  names,
  onChange,
  onRename,
}: {
  n: number
  k: number
  fast: boolean
  names: string[]
  onChange: (next: { n?: number; k?: number; fast?: boolean }) => void
  onRename: (i: number, name: string) => void
}) {
  return (
    <>
      <Section title="Templates">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Templates">
          {PRESETS.map((p) => {
            const on = p.n === n && p.k === k
            return (
              <button
                key={p.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange({ n: p.n, k: p.k })}
                className={cn(
                  'rounded-lg border p-2.5 text-left transition-[border-color,background-color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                  on
                    ? 'border-brand bg-brand-soft/50 shadow-[0_0_0_1px_var(--brand)]'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <Dots n={p.n} k={p.k} />
                <div className="mt-2 text-[13px] font-semibold">{p.label}</div>
                <div className="text-[11px] text-fg-subtle">{p.hint}</div>
              </button>
            )
          })}
        </div>
      </Section>

      <Section title="Approvals">
        <div className="space-y-2">
          <Row label="Signers" hint="Team keys that can approve">
            <NumberStepper label="signers" value={n} min={1} max={8} onChange={(v) => onChange({ n: v })} />
          </Row>
          <Row label="Needed" hint="After the delay has passed">
            <NumberStepper
              label="approvals needed"
              value={k}
              min={1}
              max={n}
              onChange={(v) => onChange({ k: v })}
            />
          </Row>
          <div className="flex items-center gap-2 rounded-lg bg-bg-subtle px-3 py-2 text-[12px] text-fg-muted">
            <Dots n={n} k={k} />
            <span>
              Any <b className="font-semibold text-fg">{k}</b> of <b className="font-semibold text-fg">{n}</b>{' '}
              can ship a release
            </span>
          </div>
        </div>
      </Section>

      <Section title="Signers">
        <ul className="space-y-1.5">
          {names.slice(0, n).map((name, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-bg-subtle font-mono text-[10.5px] text-fg-muted">
                {i + 1}
              </span>
              <input
                value={name}
                maxLength={24}
                onChange={(e) => onRename(i, e.target.value)}
                aria-label={`Name of signer ${i + 1}`}
                className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 text-[13px] transition-colors outline-none hover:border-line focus:border-brand focus:bg-surface"
              />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Timing and veto">
        <label className="flex cursor-pointer items-start justify-between gap-4 py-1">
          <span>
            <span className="block text-[13px] font-medium">Unanimous skips the delay</span>
            <span className="block text-[11.5px] leading-snug text-fg-subtle">
              All {n} together can ship an emergency fix at once
            </span>
          </span>
          <Switch
            checked={fast}
            onCheckedChange={(v) => onChange({ fast: v })}
            aria-label="Unanimous approval skips the delay"
          />
        </label>
        <div className="mt-3 space-y-2 text-[12px] text-fg-muted">
          <p className="flex gap-2">
            <Clock className="mt-0.5 size-3.5 shrink-0 text-warn" /> The delay length lives on the gate
            contract, 48 hours by default.
          </p>
          <p className="flex gap-2">
            <ShieldX className="mt-0.5 size-3.5 shrink-0 text-bad" /> Any guardian can veto during the delay.
            Every template keeps that.
          </p>
        </div>
      </Section>
    </>
  )
}

/* ------------------------------------------------------------------ layers */

export function LayersPanel({
  scene,
  sig,
  n,
  selected,
  onSelect,
  onHover,
}: {
  scene: Scene
  sig: Uint8Array
  n: number
  selected: number | null
  onSelect: (id: number) => void
  onHover: (id: number | null) => void
}) {
  const nodes = [...scene.nodes.values()]
  const inputs = nodes.filter((x) => x.kind === 'input').sort((a, b) => a.id - b.id)
  const gates = nodes.filter((x) => x.kind === 'nand' || x.kind === 'not').sort((a, b) => a.id - b.id)
  const byLayer = new Map<number, SceneNode[]>()
  for (const g of gates) byLayer.set(g.layer, [...(byLayer.get(g.layer) ?? []), g])
  const val = (id: number) => (id === LAMP ? sig[scene.output]! : sig[id]!)

  // a render helper, not a component: a component declared here would remount (and drop focus) on every render
  const item = (node: SceneNode, depth = 0) => (
    <li key={node.id}>
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        onPointerEnter={() => onHover(node.id)}
        onPointerLeave={() => onHover(null)}
        aria-current={selected === node.id || undefined}
        className={cn(
          'flex h-7 w-full items-center gap-2 rounded-md pr-2 text-left text-[12.5px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
          selected === node.id ? 'bg-brand-soft text-fg' : 'text-fg-muted hover:bg-bg-subtle hover:text-fg',
        )}
        style={{ paddingLeft: 8 + depth * 14 }}
      >
        <NodeIcon node={node} n={n} className={selected === node.id ? 'text-brand' : 'text-fg-subtle'} />
        <span className="min-w-0 flex-1 truncate">
          {node.kind === 'input' || node.kind === 'output' ? (
            node.name
          ) : (
            <span className="font-mono">{node.name}</span>
          )}
          {(node.kind === 'nand' || node.kind === 'not') && (
            <span className="ml-1.5 text-[11px] text-fg-subtle">{node.kind.toUpperCase()}</span>
          )}
        </span>
        <span
          className={cn('size-1.5 shrink-0 rounded-full', val(node.id) ? 'bg-signal-hi' : 'bg-line-strong')}
          aria-label={val(node.id) ? 'on' : 'off'}
        />
      </button>
    </li>
  )

  return (
    <div className="px-2 py-3">
      <Group title="Inputs" count={inputs.length} defaultOpen>
        {inputs.map((x) => item(x, 1))}
      </Group>
      <Group title="Gates" count={gates.length} defaultOpen>
        {[...byLayer.entries()].map(([layer, list]) => (
          <Group key={layer} title={`Layer ${layer}`} count={list.length} depth={1} defaultOpen={layer <= 3}>
            {list.map((g) => item(g, 2))}
          </Group>
        ))}
      </Group>
      <Group title="Output" count={1} defaultOpen>
        {item(scene.nodes.get(LAMP)!, 1)}
      </Group>
    </div>
  )
}

function Group({
  title,
  count,
  depth = 0,
  defaultOpen,
  children,
}: {
  title: string
  count: number
  depth?: number
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[12px] font-medium text-fg transition-colors outline-none hover:bg-bg-subtle focus-visible:ring-2 focus-visible:ring-ring"
        style={{ paddingLeft: 4 + depth * 14 }}
      >
        <ChevronRight className={cn('size-3.5 text-fg-subtle transition-transform', open && 'rotate-90')} />
        {title}
        <span className="tabular ml-auto font-mono text-[11px] text-fg-subtle">{count}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            {children}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------ inspector */

function NodeChip({
  node,
  v,
  onSelect,
  n,
}: {
  node: SceneNode
  v: number
  onSelect: (id: number) => void
  n: number
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(node.id)}
      className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-surface px-2 text-[12px] transition-colors outline-none hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring"
    >
      <NodeIcon node={node} n={n} className="text-fg-subtle" />
      <span className={node.kind === 'nand' || node.kind === 'not' ? 'font-mono' : ''}>{node.name}</span>
      <Value v={v} />
    </button>
  )
}

function MiniTruth({ kind, a, b }: { kind: 'nand' | 'not'; a: number; b: number }) {
  const rows =
    kind === 'nand'
      ? [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ]
      : [[0], [1]]
  return (
    <table className="tabular w-full text-[12px]">
      <thead>
        <tr className="text-fg-subtle">
          <th className="py-1 text-left font-medium">A</th>
          {kind === 'nand' && <th className="py-1 text-left font-medium">B</th>}
          <th className="py-1 text-left font-medium">Out</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {rows.map((r) => {
          const out = kind === 'nand' ? 1 - (r[0]! & r[1]!) : 1 - r[0]!
          const now = kind === 'nand' ? r[0] === a && r[1] === b : r[0] === a
          return (
            <tr key={r.join('')} className={cn('border-t border-line/70', now && 'bg-brand-soft/60')}>
              {r.map((x, i) => (
                <td key={i} className="py-1">
                  {x}
                </td>
              ))}
              <td className={cn('py-1 font-semibold', out ? 'text-ok' : 'text-fg-subtle')}>{out}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function Inspector({
  scene,
  sig,
  n,
  selected,
  onSelect,
  onToggleInput,
  report,
  stats,
  hex,
  cli,
  onDownload,
}: {
  scene: Scene
  sig: Uint8Array
  n: number
  selected: number | null
  onSelect: (id: number) => void
  onToggleInput: (i: number) => void
  report: PolicyReport
  stats: { gates: number; inputs: number; depth: number; bytes: number }
  hex: string
  cli: string
  onDownload: () => void
}) {
  const node = selected !== null ? scene.nodes.get(selected) : undefined
  const val = (id: number) => (id === LAMP ? sig[scene.output]! : sig[id]!)

  if (!node) {
    const out = sig[scene.output]!
    return (
      <>
        <Section title="Current scenario">
          <div
            className={cn(
              'flex items-center gap-3 rounded-xl border p-3',
              out ? 'border-ok-line bg-ok-soft' : 'border-line bg-bg-subtle',
            )}
          >
            <span
              className={cn(
                'flex size-9 items-center justify-center rounded-full',
                out ? 'bg-ok text-white' : 'bg-surface text-fg-subtle',
              )}
            >
              {out ? <Check className="size-4.5" strokeWidth={2.6} /> : <X className="size-4.5" />}
            </span>
            <div>
              <div className={cn('text-[14px] font-semibold', out ? 'text-ok' : 'text-fg')}>
                {out ? 'Release approved' : 'Release blocked'}
              </div>
              <div className="text-[12px] text-fg-muted">Flip inputs on the canvas or below it</div>
            </div>
          </div>
        </Section>
        <Section title="What this circuit allows">
          <RuleSummary report={report} compact />
        </Section>
        <Section title="Checked on every input">
          <ul className="space-y-1.5 text-[12.5px]">
            {(
              [
                ['vetoAlwaysBlocks', 'A veto always blocks'],
                ['noApprovalNoRelease', 'No approvals, no release'],
                ['moreApprovalsNeverHurt', 'More approvals never block'],
                ['waitingNeverHurts', 'Waiting longer never blocks'],
              ] as const
            ).map(([key, label]) => (
              <li key={key} className="flex items-center gap-2">
                {report.properties[key] ? (
                  <Check className="size-3.5 text-ok" strokeWidth={2.6} />
                ) : (
                  <X className="size-3.5 text-bad" />
                )}
                <span className={report.properties[key] ? '' : 'text-bad'}>{label}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11.5px] text-fg-subtle">
            {report.vectors} of {report.vectors} input combinations evaluated.
          </p>
        </Section>
        <Section title="Circuit">
          <dl className="grid grid-cols-4 gap-1.5 text-center">
            {[
              ['Gates', stats.gates],
              ['Inputs', stats.inputs],
              ['Depth', stats.depth],
              ['Size', formatBytes(stats.bytes)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-lg bg-bg-subtle px-1 py-2">
                <dt className="text-[10.5px] text-fg-subtle">{l}</dt>
                <dd className="tabular mt-0.5 font-mono text-[13px] font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-sunken py-1 pr-1 pl-2.5">
              <FileCode2 className="size-3.5 shrink-0 text-fg-subtle" />
              <code className="min-w-0 flex-1 truncate text-[11.5px] text-fg-muted">{hex}</code>
              <CopyButton value={hex} label="Copy netlist bytes" />
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-sunken py-1 pr-1 pl-2.5">
              <Terminal className="size-3.5 shrink-0 text-fg-subtle" />
              <code className="min-w-0 flex-1 truncate text-[11.5px] text-fg-muted">{cli}</code>
              <CopyButton value={cli} label="Copy CLI command" />
            </div>
            <Button variant="secondary" size="sm" className="w-full" onClick={onDownload}>
              <Download /> Download policy JSON
            </Button>
          </div>
        </Section>
      </>
    )
  }

  const v = val(node.id)
  const deciders = [...upstream(scene, node.id)]
    .map((id) => scene.nodes.get(id)!)
    .filter((x) => x.kind === 'input' && x.id !== node.id)
  const sources = node.from.map((id) => scene.nodes.get(id)!)
  const targets = node.to.map((id) => scene.nodes.get(id)!)

  return (
    <>
      <Section
        title={
          node.kind === 'input'
            ? 'Input'
            : node.kind === 'output'
              ? 'Output'
              : node.kind === 'nand'
                ? 'NAND gate'
                : 'NOT gate'
        }
      >
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg border border-line bg-bg-subtle text-fg-muted">
            <NodeIcon node={node} n={n} className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <div
              className={cn(
                'truncate text-[14px] font-semibold',
                (node.kind === 'nand' || node.kind === 'not') && 'font-mono',
              )}
            >
              {node.name}
            </div>
            <div className="text-[11.5px] text-fg-subtle">
              {node.kind === 'input'
                ? `Bit ${node.id - 2} of eval()`
                : node.kind === 'output'
                  ? 'Bit 0 of the result'
                  : `Layer ${node.layer} · signal ${node.id}`}
            </div>
          </div>
          <Value v={v} />
        </div>
        {node.kind === 'input' && (
          <>
            <p className="mt-3 text-[12.5px] leading-relaxed text-fg-muted">
              {inputMeaning(node.id - 2, n, node.name)}
            </p>
            <label className="mt-3 flex cursor-pointer items-center justify-between rounded-lg border border-line px-3 py-2">
              <span className="text-[13px] font-medium">{v ? 'On' : 'Off'}</span>
              <Switch
                checked={v === 1}
                onCheckedChange={() => onToggleInput(node.id - 2)}
                aria-label={`Toggle ${node.name}`}
              />
            </label>
          </>
        )}
        {node.kind === 'output' && (
          <p className="mt-3 text-[12.5px] leading-relaxed text-fg-muted">
            The gate contract executes a proposal only when this is <b className="font-semibold text-fg">1</b>
            . Everything on the canvas exists to decide this one bit.
          </p>
        )}
        {(node.kind === 'nand' || node.kind === 'not') && (
          <p className="mt-3 text-[12.5px] leading-relaxed text-fg-muted">
            {node.kind === 'nand'
              ? 'Outputs 1 unless both inputs are 1. Every circuit on TapeOut is built from this one gate.'
              : 'A NAND with its inputs tied together: it outputs the opposite of its input.'}
          </p>
        )}
      </Section>

      {(node.kind === 'nand' || node.kind === 'not') && (
        <Section title="Right now">
          <MiniTruth
            kind={node.kind}
            a={val(sources[0]!.id)}
            b={sources[1] ? val(sources[1].id) : val(sources[0]!.id)}
          />
        </Section>
      )}

      {sources.length > 0 && (
        <Section title="Inputs from">
          <div className="flex flex-wrap gap-1.5">
            {sources.map((s, i) => (
              <NodeChip key={`${s.id}-${i}`} node={s} v={val(s.id)} onSelect={onSelect} n={n} />
            ))}
          </div>
        </Section>
      )}
      {targets.length > 0 && (
        <Section title="Feeds into">
          <div className="flex flex-wrap gap-1.5">
            {targets.map((t) => (
              <NodeChip key={t.id} node={t} v={val(t.id)} onSelect={onSelect} n={n} />
            ))}
          </div>
        </Section>
      )}
      {node.kind !== 'input' && (
        <Section title="Decided by">
          <p className="mb-2 text-[11.5px] text-fg-subtle">
            Inputs that can reach this {node.kind === 'output' ? 'output' : 'gate'}. Everything else is dimmed
            on the canvas.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {deciders.map((d) => (
              <NodeChip key={d.id} node={d} v={val(d.id)} onSelect={onSelect} n={n} />
            ))}
          </div>
        </Section>
      )}
    </>
  )
}
