import { analyze, describe, type PolicyReport } from '@core/policy.mjs'
import { Check, CircleAlert, ShieldCheck, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useMemo, useRef } from 'react'
import { Badge } from '@/components/ui/primitives'
import { Tooltip } from '@/components/ui/overlays'
import { bitsOf, indexOf, type Circuit } from '@/lib/circuit'
import { cn } from '@/lib/utils'

export function inputLabels(signerNames: string[]) {
  return [...signerNames, 'Delay passed', 'Guardian veto']
}

export const defaultSignerNames = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => ['Alice', 'Bob', 'Carol', 'Dave', 'Erin', 'Frank', 'Grace', 'Heidi'][i] ?? `Signer ${i + 1}`,
  )

/** Clickable input switches: the accessible twin of the diagram's pins. */
export function InputSwitches({
  labels,
  inputs,
  onToggle,
  className,
}: {
  labels: string[]
  inputs: number[]
  onToggle: (i: number) => void
  className?: string
}) {
  const n = labels.length - 2
  return (
    <div className={cn('flex flex-wrap gap-2', className)} role="group" aria-label="Circuit inputs">
      {labels.map((l, i) => {
        const on = inputs[i] === 1
        const tone = i === n + 1 ? 'bad' : i === n ? 'warn' : 'ok'
        return (
          <button
            key={l}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(i)}
            className={cn(
              'inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-[background-color,border-color,color] outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
              on
                ? tone === 'ok'
                  ? 'border-ok-line bg-ok-soft text-ok'
                  : tone === 'warn'
                    ? 'border-warn-line bg-warn-soft text-warn'
                    : 'border-bad-line bg-bad-soft text-bad'
                : 'border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg',
            )}
          >
            <span
              className={cn(
                'flex size-4 items-center justify-center rounded-full border transition-colors',
                on ? 'border-current bg-current' : 'border-line-strong',
              )}
            >
              {on && <Check className="size-2.5 text-surface" strokeWidth={3.5} />}
            </span>
            {i < n ? `${l} approves` : l}
          </button>
        )
      })}
    </div>
  )
}

/** Every input combination, the current one highlighted. Clicking a row loads it. */
export function TruthTable({
  circuit,
  labels,
  inputs,
  onSelect,
  className,
}: {
  circuit: Circuit
  labels: string[]
  inputs: number[]
  onSelect?: (bits: number[]) => void
  className?: string
}) {
  const report = useReport(circuit)
  const current = indexOf(inputs)
  const rows = 1 << circuit.nIn
  const box = useRef<HTMLDivElement>(null)
  // keep the current row in view (it moves when a run steps through every case)
  useEffect(() => {
    const el = box.current
    const row = el?.querySelector<HTMLElement>('tr[aria-current]')
    if (!el || !row) return
    const head = el.querySelector('thead')?.getBoundingClientRect().height ?? 0
    const top = row.offsetTop - head
    if (top < el.scrollTop) el.scrollTop = top
    else if (row.offsetTop + row.offsetHeight > el.scrollTop + el.clientHeight)
      el.scrollTop = row.offsetTop + row.offsetHeight - el.clientHeight
  }, [current])
  return (
    <div
      ref={box}
      tabIndex={0}
      role="region"
      aria-label="Truth table"
      className={cn(
        'relative max-h-[420px] overflow-auto rounded-lg border border-line outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
        className,
      )}
    >
      <table className="tabular w-full border-collapse text-[12.5px]">
        <caption className="sr-only">
          Truth table: the circuit's output for every combination of inputs
        </caption>
        <thead className="sticky top-0 z-10 bg-surface-sunken/95 backdrop-blur">
          <tr>
            {labels.map((l, i) => (
              <th
                key={l}
                scope="col"
                className="border-b border-line px-2.5 py-2 text-left font-medium whitespace-nowrap text-fg-muted"
              >
                <Tooltip content={l}>
                  <span>
                    {i < circuit.nIn - 2 ? l.slice(0, 1) : i === circuit.nIn - 2 ? 'Delay' : 'Veto'}
                  </span>
                </Tooltip>
              </th>
            ))}
            <th scope="col" className="border-b border-l border-line px-3 py-2 text-left font-medium text-fg">
              Release
            </th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, x) => {
            const bits = bitsOf(x, circuit.nIn)
            const out = report.table[x]
            const active = x === current
            return (
              <tr
                key={x}
                onClick={onSelect ? () => onSelect(bits) : undefined}
                className={cn(
                  'relative border-b border-line/60 transition-colors last:border-0',
                  onSelect && 'cursor-pointer hover:bg-bg-subtle',
                  active && 'bg-brand-soft/60 hover:bg-brand-soft/70',
                )}
                aria-current={active || undefined}
              >
                {bits.map((b, i) => (
                  <td key={i} className={cn('px-2.5 py-1.5 font-mono', b ? 'text-fg' : 'text-fg-subtle/70')}>
                    {b}
                  </td>
                ))}
                <td className="border-l border-line px-3 py-1.5">
                  {out ? (
                    <span className="inline-flex items-center gap-1 font-medium text-ok">
                      <Check className="size-3.5" strokeWidth={2.5} /> Approved
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-fg-subtle">
                      <X className="size-3.5" /> Blocked
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="tt-active"
                      className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-brand"
                      transition={{ type: 'spring', stiffness: 600, damping: 42 }}
                    />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function useReport(circuit: Circuit): PolicyReport {
  return useMemo(() => {
    const bytes = new Uint8Array(circuit.gates.length * 7)
    circuit.gates.forEach((g, i) =>
      bytes.set([0, g.a >> 16, (g.a >> 8) & 255, g.a & 255, g.b >> 16, (g.b >> 8) & 255, g.b & 255], i * 7),
    )
    return analyze({ netlist: bytes, nIn: circuit.nIn, nOut: circuit.nOut })
  }, [circuit])
}

/** The rule in plain language, derived from the full truth table, never from the compiler. */
export function RuleSummary({
  report,
  className,
  compact,
}: {
  report: PolicyReport
  className?: string
  compact?: boolean
}) {
  const lines = useMemo(() => describe(report), [report])
  const warnings = lines.filter((l) => l.startsWith('WARNING'))
  const rule = lines.slice(1).filter((l) => !l.startsWith('WARNING'))
  return (
    <div className={cn('space-y-4', className)}>
      <ul className="space-y-2.5">
        {rule.map((l) => (
          <li key={l} className="flex gap-2.5 text-[14px] leading-snug">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
            <span>{l}</span>
          </li>
        ))}
        {warnings.map((l) => (
          <li key={l} className="flex gap-2.5 text-[14px] leading-snug text-bad">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            <span>{l.replace(/^WARNING: /, '')}</span>
          </li>
        ))}
      </ul>
      {!compact && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Badge tone="ok" size="sm">
            <Check /> {report.vectors} of {report.vectors} inputs checked
          </Badge>
          <Badge tone="neutral" size="sm">
            {report.gates} NAND gates
          </Badge>
          {Object.entries({
            vetoAlwaysBlocks: 'Veto always blocks',
            noApprovalNoRelease: 'No approvals, no release',
            moreApprovalsNeverHurt: 'Monotonic',
            waitingNeverHurts: 'Waiting never hurts',
          }).map(([k, label]) =>
            report.properties[k as keyof PolicyReport['properties']] ? (
              <Badge key={k} tone="outline" size="sm">
                <Check className="text-ok" /> {label}
              </Badge>
            ) : (
              <Badge key={k} tone="bad" size="sm">
                <X /> {label}
              </Badge>
            ),
          )}
        </div>
      )}
    </div>
  )
}
