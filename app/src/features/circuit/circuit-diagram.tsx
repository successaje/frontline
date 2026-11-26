import { useMemo, type KeyboardEvent } from 'react'
import { layout, signals, type Circuit, type LayoutNode } from '@/lib/circuit'
import { cn } from '@/lib/utils'

const WAVE_MS = 42 // per layer: the visible speed of the signal wave

function outPoint(n: LayoutNode) {
  return { x: n.x + (n.kind === 'input' ? 6 : n.kind === 'not' ? 12 : 16), y: n.y }
}
function inPoints(n: LayoutNode) {
  if (n.kind === 'not') return [{ x: n.x - 10, y: n.y }]
  return [
    { x: n.x - 11, y: n.y - 4.5 },
    { x: n.x - 11, y: n.y + 4.5 },
  ]
}
const wire = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = Math.max(14, (b.x - a.x) * 0.55)
  return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`
}

export function CircuitDiagram({
  circuit,
  inputs,
  labels,
  onToggle,
  className,
  outputLabels = ['Blocked', 'Approved'],
}: {
  circuit: Circuit
  inputs: number[]
  labels: string[]
  onToggle?: (i: number) => void
  className?: string
  outputLabels?: [string, string]
}) {
  const lay = useMemo(() => layout(circuit), [circuit])
  const sig = useMemo(() => signals(circuit, inputs), [circuit, inputs])
  const out = lay.nodes.get(lay.output)!
  const outV = sig[lay.output]!
  const lamp = { x: out.x + 74, y: out.y }
  const delay = (layer: number) => ({ transitionDelay: `${layer * WAVE_MS}ms` })

  const key = (i: number) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onToggle?.(i)
    }
  }

  return (
    <div className={cn('overflow-x-auto', className)}>
      <svg
        viewBox={`0 0 ${lamp.x + 70} ${lay.height}`}
        className="mx-auto block h-auto w-full min-w-[560px] select-none"
        role="group"
        aria-label={`Circuit with ${circuit.gates.length} NAND gates. Output: ${outputLabels[outV]}.`}
      >
        {/* wires */}
        <g fill="none" strokeLinecap="round">
          {lay.order
            .filter((n) => n.kind !== 'input')
            .flatMap((n) =>
              n.from.map((src, k) => {
                const s = lay.nodes.get(src)!
                const hi = sig[src] === 1
                const d = wire(outPoint(s), inPoints(n)[Math.min(k, inPoints(n).length - 1)]!)
                return (
                  <g key={`${src}-${n.signal}-${k}`}>
                    <path
                      d={d}
                      className={cn('transition-[stroke,stroke-width] duration-200', hi ? 'stroke-signal-hi' : 'stroke-line-strong')}
                      strokeWidth={hi ? 1.6 : 1.15}
                      style={delay(s.layer)}
                    />
                    {hi && <path d={d} className="animate-wire stroke-signal-hi/80" strokeWidth={1.6} strokeDasharray="2 10" />}
                  </g>
                )
              }),
            )}
          <path
            d={wire(outPoint(out), { x: lamp.x - 15, y: lamp.y })}
            className={cn('transition-[stroke] duration-200', outV ? 'stroke-signal-hi' : 'stroke-line-strong')}
            strokeWidth={outV ? 1.8 : 1.2}
            style={delay(out.layer)}
          />
        </g>

        {/* gates */}
        {lay.order
          .filter((n) => n.kind !== 'input')
          .map((n) => {
            const hi = sig[n.signal] === 1
            const cls = cn(
              'transition-[fill,stroke] duration-200',
              hi ? 'fill-signal-hi/12 stroke-signal-hi' : 'fill-surface stroke-line-strong',
            )
            return (
              <g key={n.signal} style={delay(n.layer)}>
                <title>{`${n.kind === 'not' ? 'NOT' : 'NAND'} → ${hi ? 1 : 0}`}</title>
                {n.kind === 'nand' ? (
                  <path
                    d={`M${n.x - 11},${n.y - 9} H${n.x + 1} A9,9 0 0 1 ${n.x + 1},${n.y + 9} H${n.x - 11} Z`}
                    className={cls}
                    strokeWidth={1.3}
                    style={delay(n.layer)}
                  />
                ) : (
                  <path
                    d={`M${n.x - 10},${n.y - 7.5} L${n.x + 6},${n.y} L${n.x - 10},${n.y + 7.5} Z`}
                    className={cls}
                    strokeWidth={1.3}
                    strokeLinejoin="round"
                    style={delay(n.layer)}
                  />
                )}
                <circle
                  cx={n.x + (n.kind === 'not' ? 9 : 13)}
                  cy={n.y}
                  r={2.6}
                  className={cls}
                  strokeWidth={1.3}
                  style={delay(n.layer)}
                />
              </g>
            )
          })}

        {/* inputs */}
        {lay.order
          .filter((n) => n.kind === 'input')
          .map((n) => {
            const i = n.signal - 2
            const hi = sig[n.signal] === 1
            const interactive = !!onToggle
            return (
              <g
                key={n.signal}
                role={interactive ? 'switch' : undefined}
                aria-checked={interactive ? hi : undefined}
                aria-label={interactive ? labels[i] : undefined}
                tabIndex={interactive ? 0 : undefined}
                onClick={interactive ? () => onToggle(i) : undefined}
                onKeyDown={interactive ? key(i) : undefined}
                className={cn('outline-none', interactive && 'cursor-pointer [&:focus-visible_rect]:stroke-brand')}
              >
                <rect
                  x={4}
                  y={n.y - 12}
                  width={n.x - 2}
                  height={24}
                  rx={7}
                  className={cn(
                    'transition-[fill,stroke] duration-200',
                    hi ? 'fill-signal-hi/10 stroke-signal-hi/40' : 'fill-surface-sunken stroke-line',
                    interactive && 'hover:stroke-line-strong',
                  )}
                  strokeWidth={1}
                />
                <text
                  x={13}
                  y={n.y + 4.5}
                  className={cn('font-sans text-[12.5px] font-medium', hi ? 'fill-fg' : 'fill-fg-muted')}
                >
                  {labels[i]}
                </text>
                <circle
                  cx={n.x + 2}
                  cy={n.y}
                  r={4.2}
                  className={cn('transition-[fill,stroke] duration-200', hi ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface stroke-line-strong')}
                  strokeWidth={1.3}
                />
              </g>
            )
          })}

        {/* output lamp */}
        <g style={delay(out.layer + 1)}>
          <circle
            cx={lamp.x}
            cy={lamp.y}
            r={15}
            className={cn('transition-[fill,stroke] duration-300', outV ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface stroke-line-strong')}
            strokeWidth={1.5}
            style={delay(out.layer + 1)}
          />
          {outV ? (
            <path
              d={`M${lamp.x - 5.5},${lamp.y + 0.5} l3.8,3.8 l7,-7.4`}
              fill="none"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-white"
            />
          ) : (
            <path
              d={`M${lamp.x - 4.5},${lamp.y - 4.5} l9,9 m0,-9 l-9,9`}
              fill="none"
              strokeWidth={2}
              strokeLinecap="round"
              className="stroke-fg-subtle"
            />
          )}
          <text
            x={lamp.x}
            y={lamp.y + 31}
            textAnchor="middle"
            className={cn('font-sans text-[11px] font-semibold', outV ? 'fill-signal-hi' : 'fill-fg-subtle')}
          >
            {outputLabels[outV]}
          </text>
        </g>
      </svg>
    </div>
  )
}
