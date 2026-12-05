import { memo, type PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { INPUT_W, LAMP, inPoint, outPoint, wirePath, type Scene, type SceneNode } from './model'

const WAVE_MS = 40 // per layer: the visible speed of the signal wave

export interface SceneProps {
  scene: Scene
  sig: Uint8Array
  /** when set, nodes outside it are dimmed */
  focus: Set<number> | null
  hovered: number | null
  showNames: boolean
  draggable: boolean
  onNodePointerDown: (id: number, e: ReactPointerEvent) => void
  onHover: (id: number | null) => void
}

const value = (scene: Scene, sig: Uint8Array, id: number) => (id === LAMP ? sig[scene.output]! : sig[id]!)

/** The circuit in world coordinates. Pure drawing; the canvas owns the camera and the gestures. */
export const SceneGraphics = memo(function SceneGraphics({
  scene,
  sig,
  focus,
  hovered,
  showNames,
  draggable,
  onNodePointerDown,
  onHover,
}: SceneProps) {
  const delay = (layer: number) => ({ transitionDelay: `${layer * WAVE_MS}ms` })
  const dim = (id: number) => (focus && !focus.has(id) ? 0.22 : 1)
  const nodeProps = (n: SceneNode) => ({
    'data-node': n.id,
    onPointerDown: (e: ReactPointerEvent) => onNodePointerDown(n.id, e),
    onPointerEnter: () => onHover(n.id),
    onPointerLeave: () => onHover(null),
    className: cn(
      'transition-opacity duration-300',
      !draggable ? 'cursor-grab' : n.kind === 'input' ? 'cursor-pointer' : 'cursor-default',
    ),
    style: { opacity: dim(n.id) },
  })

  return (
    <g>
      {/* wires */}
      <g fill="none" strokeLinecap="round">
        {scene.order
          .filter((n) => n.kind !== 'input')
          .flatMap((n) =>
            n.from.map((src, k) => {
              const s = scene.nodes.get(src)!
              const hi = value(scene, sig, src) === 1
              const lit = hovered === src || hovered === n.id
              const d = wirePath(outPoint(s), inPoint(n, Math.min(k, n.kind === 'nand' ? 1 : 0)))
              const faded = focus && !(focus.has(src) && focus.has(n.id))
              return (
                <g
                  key={`${src}-${n.id}-${k}`}
                  style={{ opacity: faded ? 0.16 : 1 }}
                  className="transition-opacity duration-300"
                >
                  <path
                    d={d}
                    className={cn(
                      'transition-[stroke,stroke-width] duration-200',
                      lit ? 'stroke-brand' : hi ? 'stroke-signal-hi' : 'stroke-line-strong',
                    )}
                    strokeWidth={lit ? 2 : hi ? 1.7 : 1.2}
                    style={delay(s.layer)}
                  />
                  {hi && (
                    <path
                      d={d}
                      className="animate-wire stroke-signal-hi/80"
                      strokeWidth={1.7}
                      strokeDasharray="2 10"
                    />
                  )}
                </g>
              )
            }),
          )}
      </g>

      {/* gates */}
      {scene.order
        .filter((n) => n.kind === 'nand' || n.kind === 'not')
        .map((n) => {
          const hi = value(scene, sig, n.id) === 1
          const cls = cn(
            'transition-[fill,stroke] duration-200',
            hi ? 'fill-signal-hi/12 stroke-signal-hi' : 'fill-surface stroke-line-strong',
          )
          return (
            <g key={n.id} {...nodeProps(n)}>
              <title>{`${n.name}: ${n.kind === 'not' ? 'NOT' : 'NAND'} → ${hi ? 1 : 0}`}</title>
              {/* generous hit area */}
              <rect x={n.x - 16} y={n.y - 14} width={36} height={28} fill="transparent" />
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
              {showNames && (
                <text
                  x={n.x - 11}
                  y={n.y - 13}
                  className="pointer-events-none fill-fg-subtle font-mono text-[8px]"
                >
                  {n.name}
                </text>
              )}
            </g>
          )
        })}

      {/* inputs */}
      {scene.order
        .filter((n) => n.kind === 'input')
        .map((n) => {
          const hi = value(scene, sig, n.id) === 1
          const label = n.name.length > 15 ? `${n.name.slice(0, 14)}…` : n.name
          return (
            <g key={n.id} {...nodeProps(n)}>
              <rect
                x={n.x - INPUT_W}
                y={n.y - 12}
                width={INPUT_W + 2}
                height={24}
                rx={7}
                className={cn(
                  'transition-[fill,stroke] duration-200',
                  hi ? 'fill-signal-hi/10 stroke-signal-hi/40' : 'fill-surface-sunken stroke-line',
                )}
                strokeWidth={1}
              />
              <text
                x={n.x - INPUT_W + 11}
                y={n.y + 4.3}
                className={cn(
                  'pointer-events-none font-sans text-[12.5px] font-medium',
                  hi ? 'fill-fg' : 'fill-fg-muted',
                )}
              >
                {label}
              </text>
              <text
                x={n.x - 8}
                y={n.y + 3.8}
                textAnchor="end"
                className={cn(
                  'pointer-events-none font-mono text-[10px]',
                  hi ? 'fill-signal-hi' : 'fill-fg-subtle',
                )}
              >
                {hi}
              </text>
              <circle
                cx={n.x + 2}
                cy={n.y}
                r={4.2}
                className={cn(
                  'transition-[fill,stroke] duration-200',
                  hi ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface stroke-line-strong',
                )}
                strokeWidth={1.3}
              />
            </g>
          )
        })}

      {/* release lamp */}
      {(() => {
        const n = scene.nodes.get(LAMP)!
        const on = value(scene, sig, LAMP) === 1
        return (
          <g {...nodeProps(n)} style={{ ...delay(n.layer), opacity: dim(LAMP) }}>
            {on && <circle cx={n.x} cy={n.y} r={26} className="fill-signal-hi/15" />}
            <circle
              cx={n.x}
              cy={n.y}
              r={15}
              className={cn(
                'transition-[fill,stroke] duration-300',
                on ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface stroke-line-strong',
              )}
              strokeWidth={1.5}
              style={delay(n.layer)}
            />
            {on ? (
              <path
                d={`M${n.x - 5.5},${n.y + 0.5} l3.8,3.8 l7,-7.4`}
                fill="none"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-white"
              />
            ) : (
              <path
                d={`M${n.x - 4.5},${n.y - 4.5} l9,9 m0,-9 l-9,9`}
                fill="none"
                strokeWidth={2}
                strokeLinecap="round"
                className="stroke-fg-subtle"
              />
            )}
            <text
              x={n.x}
              y={n.y + 31}
              textAnchor="middle"
              className={cn(
                'pointer-events-none font-sans text-[11px] font-semibold',
                on ? 'fill-signal-hi' : 'fill-fg-subtle',
              )}
            >
              {on ? 'Approved' : 'Blocked'}
            </text>
          </g>
        )
      })()}
    </g>
  )
})
