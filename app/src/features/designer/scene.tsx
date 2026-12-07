import { memo, type PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { INPUT_H, INPUT_W, LAMP, OUT_H, OUT_W, inPoint, outPoint, wirePath, type Scene, type SceneNode } from './model'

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

/** What an input stands for, read from its label: a signer, the delay, or the veto. */
function inputRole(name: string): 'delay' | 'veto' | 'signer' {
  if (/delay|time|wait/i.test(name)) return 'delay'
  if (/veto|guardian/i.test(name)) return 'veto'
  return 'signer'
}

const ROLE = {
  signer: { chip: 'fill-brand/12 stroke-brand/30', glyph: 'fill-brand' },
  delay: { chip: 'fill-warn/14 stroke-warn/35', glyph: 'stroke-warn' },
  veto: { chip: 'fill-bad/12 stroke-bad/30', glyph: 'stroke-bad' },
} as const

/**
 * The circuit in world coordinates, drawn like a node editor: inputs are cards with a switch, gates
 * are IEEE symbols, the release is a card, and live wires glow and carry the signal. Pure drawing;
 * the canvas owns the camera and the gestures.
 */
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
  const dim = (id: number) => (focus && !focus.has(id) ? 0.2 : 1)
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
      <defs>
        {/* a soft halo in the live-signal colour */}
        <filter id="fl-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feDropShadow dx="0" dy="0" stdDeviation="3.2" style={{ floodColor: 'var(--signal-hi)' }} floodOpacity="0.55" />
        </filter>
        <filter id="fl-lift" x="-20%" y="-30%" width="140%" height="170%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#000" floodOpacity="0.14" />
        </filter>
        <linearGradient id="fl-gate-hi" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--signal-hi)', stopOpacity: 0.28 }} />
          <stop offset="1" style={{ stopColor: 'var(--signal-hi)', stopOpacity: 0.1 }} />
        </linearGradient>
      </defs>

      {/* wires: a hairline when low; a glowing line with the signal travelling along it when high */}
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
                  style={{ opacity: faded ? 0.14 : 1 }}
                  className="transition-opacity duration-300"
                >
                  {hi && <path d={d} className="stroke-signal-hi/15" strokeWidth={7} />}
                  <path
                    d={d}
                    className={cn(
                      'transition-[stroke,stroke-width] duration-200',
                      lit ? 'stroke-brand' : hi ? 'stroke-signal-hi' : 'stroke-line-strong',
                    )}
                    strokeWidth={lit ? 2.4 : hi ? 2 : 1.4}
                    style={delay(s.layer)}
                  />
                  {hi && (
                    <path
                      d={d}
                      className="animate-wire stroke-signal-hi"
                      strokeWidth={3}
                      strokeDasharray="0.5 11.5"
                      opacity={0.9}
                    />
                  )}
                </g>
              )
            }),
          )}
      </g>

      {/* fan-out junctions: one dot where a signal splits */}
      {scene.order
        .filter((n) => n.kind !== 'input' && n.kind !== 'output' && n.to.length > 1)
        .map((n) => {
          const p = outPoint(n)
          const hi = value(scene, sig, n.id) === 1
          return (
            <circle
              key={`j${n.id}`}
              cx={p.x}
              cy={p.y}
              r={2.6}
              className={cn('transition-[fill] duration-200', hi ? 'fill-signal-hi' : 'fill-line-strong')}
              style={{ opacity: dim(n.id), ...delay(n.layer) }}
            />
          )
        })}

      {/* gates */}
      {scene.order
        .filter((n) => n.kind === 'nand' || n.kind === 'not')
        .map((n) => {
          const hi = value(scene, sig, n.id) === 1
          const body = cn(
            'transition-[fill,stroke] duration-200',
            hi ? 'stroke-signal-hi' : 'fill-surface stroke-line-strong',
          )
          const { x, y } = n
          const isNand = n.kind === 'nand'
          return (
            <g key={n.id} {...nodeProps(n)}>
              <title>{`${n.name}: ${isNand ? 'NAND' : 'NOT'} → ${hi ? 1 : 0}`}</title>
              {/* generous hit area */}
              <rect x={x - 28} y={y - 20} width={50} height={40} rx={8} fill="transparent" />
              {/* input leads */}
              <g className={hi ? 'stroke-signal-hi/70' : 'stroke-line-strong'} strokeWidth={1.4}>
                {isNand ? (
                  <>
                    <line x1={x - 25} y1={y - 7} x2={x - 18} y2={y - 7} />
                    <line x1={x - 25} y1={y + 7} x2={x - 18} y2={y + 7} />
                  </>
                ) : (
                  <line x1={x - 23} y1={y} x2={x - 16} y2={y} />
                )}
              </g>
              <g filter={hi ? 'url(#fl-glow)' : undefined} style={delay(n.layer)}>
                <path
                  d={
                    isNand
                      ? `M${x - 18},${y - 14} H${x - 3} A14,14 0 0 1 ${x - 3},${y + 14} H${x - 18} Z`
                      : `M${x - 16},${y - 12} L${x + 6},${y} L${x - 16},${y + 12} Z`
                  }
                  className={body}
                  fill={hi ? 'url(#fl-gate-hi)' : undefined}
                  strokeWidth={1.6}
                  strokeLinejoin="round"
                />
                <circle
                  cx={x + (isNand ? 14.5 : 9.5)}
                  cy={y}
                  r={3.5}
                  className={cn('transition-[fill,stroke] duration-200', hi ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface stroke-line-strong')}
                  strokeWidth={1.6}
                />
              </g>
              {showNames && (
                <text
                  x={x - 3}
                  y={y + 29}
                  textAnchor="middle"
                  className={cn('pointer-events-none font-mono text-[9px]', hi ? 'fill-signal-hi' : 'fill-fg-subtle')}
                >
                  {n.name}
                </text>
              )}
            </g>
          )
        })}

      {/* inputs: cards with a switch */}
      {scene.order
        .filter((n) => n.kind === 'input')
        .map((n) => {
          const hi = value(scene, sig, n.id) === 1
          const role = inputRole(n.name)
          const label = n.name.length > 16 ? `${n.name.slice(0, 15)}…` : n.name
          const left = n.x - INPUT_W
          const top = n.y - INPUT_H / 2
          const chip = { cx: left + 24, cy: n.y }
          const sw = { x: n.x - 48, y: n.y - 9 }
          return (
            <g key={n.id} {...nodeProps(n)}>
              <title>{`${n.name}: ${hi ? 'on (1)' : 'off (0)'}. Click to flip.`}</title>
              <rect
                x={left}
                y={top}
                width={INPUT_W}
                height={INPUT_H}
                rx={12}
                filter="url(#fl-lift)"
                className={cn(
                  'fill-surface transition-[stroke] duration-200',
                  hi ? 'stroke-signal-hi/60' : 'stroke-line-strong',
                )}
                strokeWidth={1}
              />
              {/* role chip: a signer's initial, a clock for the delay, a shield for the veto */}
              <circle cx={chip.cx} cy={chip.cy} r={13} className={ROLE[role].chip} strokeWidth={1} />
              {role === 'signer' && (
                <text
                  x={chip.cx}
                  y={chip.cy + 4.3}
                  textAnchor="middle"
                  className={cn('pointer-events-none font-sans text-[12px] font-semibold', ROLE.signer.glyph)}
                >
                  {n.name.trim().charAt(0).toUpperCase()}
                </text>
              )}
              {role === 'delay' && (
                <g className={ROLE.delay.glyph} fill="none" strokeWidth={1.6} strokeLinecap="round">
                  <circle cx={chip.cx} cy={chip.cy} r={6} />
                  <path d={`M${chip.cx},${chip.cy - 3.2} V${chip.cy} L${chip.cx + 2.4},${chip.cy + 1.6}`} />
                </g>
              )}
              {role === 'veto' && (
                <g className={ROLE.veto.glyph} fill="none" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
                  <path
                    d={`M${chip.cx},${chip.cy - 6.5} L${chip.cx + 5.5},${chip.cy - 4.3} V${chip.cy} C${chip.cx + 5.5},${chip.cy + 3.6} ${chip.cx + 2.6},${chip.cy + 5.8} ${chip.cx},${chip.cy + 6.8} C${chip.cx - 2.6},${chip.cy + 5.8} ${chip.cx - 5.5},${chip.cy + 3.6} ${chip.cx - 5.5},${chip.cy} V${chip.cy - 4.3} Z`}
                  />
                  <path d={`M${chip.cx - 2.4},${chip.cy - 1.2} L${chip.cx + 2.4},${chip.cy + 2.4} M${chip.cx + 2.4},${chip.cy - 1.2} L${chip.cx - 2.4},${chip.cy + 2.4}`} />
                </g>
              )}
              <text
                x={left + 46}
                y={n.y + 4.5}
                className={cn('pointer-events-none font-sans text-[13px] font-medium', hi ? 'fill-fg' : 'fill-fg-muted')}
              >
                {label}
              </text>
              {/* the switch */}
              <rect
                x={sw.x}
                y={sw.y}
                width={30}
                height={18}
                rx={9}
                className={cn('transition-[fill] duration-200', hi ? 'fill-signal-hi' : 'fill-line-strong')}
              />
              <circle
                cx={hi ? sw.x + 21 : sw.x + 9}
                cy={n.y}
                r={6.5}
                className="fill-white transition-[cx] duration-200"
                style={{ filter: 'drop-shadow(0 1px 1px rgb(0 0 0 / 0.25))' }}
              />
              {/* output port */}
              <circle
                cx={n.x}
                cy={n.y}
                r={5}
                filter={hi ? 'url(#fl-glow)' : undefined}
                className={cn(
                  'transition-[fill,stroke] duration-200',
                  hi ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface stroke-line-strong',
                )}
                strokeWidth={1.5}
              />
            </g>
          )
        })}

      {/* the release: the circuit's single output */}
      {(() => {
        const n = scene.nodes.get(LAMP)!
        const on = value(scene, sig, LAMP) === 1
        const top = n.y - OUT_H / 2
        const lamp = { cx: n.x + 32, cy: n.y }
        return (
          <g {...nodeProps(n)} style={{ ...delay(n.layer), opacity: dim(LAMP) }}>
            <rect
              x={n.x}
              y={top}
              width={OUT_W}
              height={OUT_H}
              rx={16}
              filter={on ? 'url(#fl-glow)' : 'url(#fl-lift)'}
              className={cn(
                'fill-surface transition-[stroke] duration-300',
                on ? 'stroke-signal-hi' : 'stroke-line-strong',
              )}
              strokeWidth={on ? 1.5 : 1}
              style={delay(n.layer)}
            />
            {on && <circle cx={lamp.cx} cy={lamp.cy} r={22} className="fill-signal-hi/15" />}
            <circle
              cx={lamp.cx}
              cy={lamp.cy}
              r={15}
              className={cn(
                'transition-[fill,stroke] duration-300',
                on ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface-sunken stroke-line-strong',
              )}
              strokeWidth={1.5}
              style={delay(n.layer)}
            />
            {on ? (
              <path
                d={`M${lamp.cx - 5.5},${lamp.cy + 0.5} l3.8,3.8 l7,-7.4`}
                fill="none"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-white"
              />
            ) : (
              <path
                d={`M${lamp.cx - 4.5},${lamp.cy - 4.5} l9,9 m0,-9 l-9,9`}
                fill="none"
                strokeWidth={2}
                strokeLinecap="round"
                className="stroke-fg-subtle"
              />
            )}
            <text x={n.x + 58} y={n.y - 5} className="pointer-events-none fill-fg-subtle font-sans text-[10.5px] font-medium tracking-wide uppercase">
              Release
            </text>
            <text
              x={n.x + 58}
              y={n.y + 13}
              className={cn('pointer-events-none font-sans text-[15px] font-semibold', on ? 'fill-signal-hi' : 'fill-fg')}
            >
              {on ? 'Approved' : 'Blocked'}
            </text>
            {/* input port */}
            <circle
              cx={n.x}
              cy={n.y}
              r={5}
              className={cn(
                'transition-[fill,stroke] duration-200',
                on ? 'fill-signal-hi stroke-signal-hi' : 'fill-surface stroke-line-strong',
              )}
              strokeWidth={1.5}
            />
          </g>
        )
      })()}
    </g>
  )
})
