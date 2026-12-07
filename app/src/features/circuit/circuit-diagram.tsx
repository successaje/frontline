import { useMemo, useState, type KeyboardEvent } from 'react'
import { bbox, buildScene, sceneBounds, type Offsets } from '@/features/designer/model'
import { SceneGraphics } from '@/features/designer/scene'
import { signals, type Circuit } from '@/lib/circuit'
import { cn } from '@/lib/utils'

const NO_OFFSETS: Offsets = {}
const noop = () => {}

/**
 * A circuit drawn exactly as the policy designer draws it, sized to its container. With `onToggle`
 * the input cards are switches (click, Enter or Space) for exploring what would change the outcome.
 */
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
  const key = labels.join('\u0000')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scene = useMemo(() => buildScene(circuit, labels, NO_OFFSETS, { compact: true }), [circuit, key])
  const sig = useMemo(() => signals(circuit, inputs), [circuit, inputs])
  const [hovered, setHovered] = useState<number | null>(null)
  const b = sceneBounds(scene, 14)
  const outV = sig[scene.output]!

  const onKey = (i: number) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onToggle?.(i)
    }
  }

  return (
    <div className={cn('overflow-x-auto', className)}>
      <svg
        viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`}
        className="mx-auto block h-auto w-full min-w-[620px] select-none"
        role="group"
        aria-label={`Circuit with ${circuit.gates.length} NAND gates. Output: ${outputLabels[outV]}.`}
      >
        <SceneGraphics
          scene={scene}
          sig={sig}
          focus={null}
          hovered={hovered}
          showNames={false}
          draggable
          onNodePointerDown={noop}
          onHover={setHovered}
        />
        {/* the input cards double as switches, reachable by keyboard */}
        {onToggle &&
          scene.order
            .filter((n) => n.kind === 'input')
            .map((n) => {
              const r = bbox(n)
              const i = n.id - 2
              return (
                <rect
                  key={n.id}
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={r.h}
                  rx={12}
                  fill="transparent"
                  role="switch"
                  aria-checked={sig[n.id] === 1}
                  aria-label={labels[i]}
                  tabIndex={0}
                  onClick={() => onToggle(i)}
                  onKeyDown={onKey(i)}
                  onPointerEnter={() => setHovered(n.id)}
                  onPointerLeave={() => setHovered(null)}
                  className="cursor-pointer outline-none focus-visible:stroke-brand focus-visible:[stroke-width:2]"
                />
              )
            })}
      </svg>
    </div>
  )
}
