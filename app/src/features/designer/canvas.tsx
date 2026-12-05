import { Frame } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { cn } from '@/lib/utils'
import { LAMP, bbox, sceneBounds, type Offsets, type Scene } from './model'
import { SceneGraphics } from './scene'
import { toScreen, toWorld, type Box, type View } from './viewport'

export type Tool = 'move' | 'hand'

const KIND_LABEL = { input: 'Input', nand: 'NAND', not: 'NOT', output: 'Output' } as const

function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => e && setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

export function DesignerCanvas({
  containerRef,
  view,
  setView,
  scene,
  sig,
  tool,
  panning,
  selected,
  onSelect,
  hovered,
  onHover,
  offsets,
  setOffsets,
  focus,
  onToggleInput,
  frameTitle,
  frameMeta,
  showMinimap,
  children,
}: {
  containerRef: RefObject<HTMLDivElement | null>
  view: View
  setView: (v: View | ((v: View) => View)) => void
  scene: Scene
  sig: Uint8Array
  tool: Tool
  /** space held: the hand tool, temporarily */
  panning: boolean
  selected: number | null
  onSelect: (id: number | null) => void
  hovered: number | null
  onHover: (id: number | null) => void
  offsets: Offsets
  setOffsets: (fn: (o: Offsets) => Offsets) => void
  /** dim everything outside this set */
  focus: Set<number> | null
  onToggleInput: (i: number) => void
  frameTitle: string
  frameMeta: string
  showMinimap: boolean
  children?: ReactNode
}) {
  const size = useSize(containerRef)
  const [gesture, setGesture] = useState<'pan' | 'drag' | null>(null)
  const touches = useRef(new Set<number>())
  const hand = tool === 'hand' || panning

  // a drag on empty canvas (or anywhere with the hand) pans
  const startPan = (e: ReactPointerEvent) => {
    if (e.pointerType === 'touch') {
      touches.current.add(e.pointerId)
      if (touches.current.size > 1) return // the pinch takes over
    } else if (e.button !== 0 && e.button !== 1) return
    const start = { x: e.clientX, y: e.clientY }
    const from = view
    let moved = false
    setGesture('pan')
    const move = (ev: PointerEvent) => {
      if (touches.current.size > 1) return
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true
      setView({ ...from, x: from.x + dx, y: from.y + dy })
    }
    const up = (ev: PointerEvent) => {
      touches.current.delete(ev.pointerId)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      setGesture(null)
      if (!moved && !hand) onSelect(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  // pressing a node: click selects (and flips an input), dragging moves it
  const onNodePointerDown = useCallback(
    (id: number, e: ReactPointerEvent) => {
      if (hand || e.button !== 0) return // let it bubble into a pan
      e.stopPropagation()
      const start = { x: e.clientX, y: e.clientY }
      const k = view.k
      const base = offsets[id] ?? { dx: 0, dy: 0 }
      let moved = false
      const move = (ev: PointerEvent) => {
        const dx = (ev.clientX - start.x) / k
        const dy = (ev.clientY - start.y) / k
        if (!moved && Math.hypot(dx * k, dy * k) < 4) return
        if (!moved) {
          moved = true
          setGesture('drag')
          onSelect(id)
        }
        const snap = (v: number) => Math.round(v / 2) * 2
        setOffsets((o) => ({ ...o, [id]: { dx: snap(base.dx + dx), dy: snap(base.dy + dy) } }))
      }
      const up = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', up)
        setGesture(null)
        if (moved) return
        onSelect(id)
        const n = scene.nodes.get(id)
        if (n?.kind === 'input') onToggleInput(id - 2)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', up)
    },
    [hand, view.k, offsets, setOffsets, onSelect, onToggleInput, scene],
  )

  const bounds = sceneBounds(scene)
  const frameAt = toScreen(view, { x: bounds.x, y: bounds.y })
  const grid = view.k < 0.6 ? 48 : 24
  const sel = selected !== null ? scene.nodes.get(selected) : undefined
  const hov = hovered !== null && hovered !== selected ? scene.nodes.get(hovered) : undefined
  const screenBox = (b: Box) => {
    const p = toScreen(view, b)
    return { x: p.x, y: p.y, w: b.w * view.k, h: b.h * view.k }
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={startPan}
      tabIndex={0}
      role="region"
      aria-label="Circuit canvas. Scroll or drag to pan, hold Command or Control and scroll to zoom. Arrow keys pan."
      onKeyDown={(e) => {
        const step = e.shiftKey ? 240 : 48
        const d = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[
          e.key
        ]
        if (!d) return
        e.preventDefault()
        setView((v) => ({ ...v, x: v.x + d[0]!, y: v.y + d[1]! }))
      }}
      className={cn(
        'relative min-h-0 flex-1 touch-none overflow-hidden bg-bg-subtle outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        hand
          ? gesture === 'pan'
            ? 'cursor-grabbing'
            : 'cursor-grab'
          : gesture === 'pan'
            ? 'cursor-grabbing'
            : 'cursor-default',
        gesture === 'drag' && 'cursor-grabbing',
      )}
      style={{
        backgroundImage:
          'radial-gradient(circle, color-mix(in oklch, var(--fg) 16%, transparent) 1px, transparent 1.2px)',
        backgroundSize: `${grid * view.k}px ${grid * view.k}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
    >
      <svg
        className="absolute inset-0 size-full"
        aria-hidden={false}
        role="img"
        aria-label={`${frameTitle}: ${frameMeta}`}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {/* the frame hugs its contents, like an auto-layout frame */}
          <rect
            x={bounds.x}
            y={bounds.y}
            width={bounds.w}
            height={bounds.h}
            rx={16}
            className="fill-surface stroke-line"
            strokeWidth={1 / view.k}
          />
          <SceneGraphics
            scene={scene}
            sig={sig}
            focus={focus}
            hovered={hovered}
            showNames={view.k >= 0.85}
            draggable={!hand}
            onNodePointerDown={onNodePointerDown}
            onHover={onHover}
          />
        </g>

        {/* screen-space chrome: constant size at every zoom */}
        {hov &&
          (() => {
            const b = screenBox(bbox(hov))
            return (
              <rect
                x={b.x - 3}
                y={b.y - 3}
                width={b.w + 6}
                height={b.h + 6}
                rx={5}
                fill="none"
                className="pointer-events-none stroke-brand"
                strokeWidth={1}
              />
            )
          })()}
        {sel &&
          (() => {
            const b = screenBox(bbox(sel))
            const r = { x: b.x - 4, y: b.y - 4, w: b.w + 8, h: b.h + 8 }
            const tag = `${KIND_LABEL[sel.kind]} · ${sel.name}`
            const tw = tag.length * 6.1 + 14
            return (
              <g className="pointer-events-none">
                <rect
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={r.h}
                  rx={4}
                  fill="none"
                  className="stroke-brand"
                  strokeWidth={1.5}
                />
                {[
                  [r.x, r.y],
                  [r.x + r.w, r.y],
                  [r.x, r.y + r.h],
                  [r.x + r.w, r.y + r.h],
                ].map(([x, y], i) => (
                  <rect
                    key={i}
                    x={x! - 3.5}
                    y={y! - 3.5}
                    width={7}
                    height={7}
                    rx={1.5}
                    className="fill-white stroke-brand"
                    strokeWidth={1.5}
                  />
                ))}
                <rect
                  x={r.x + r.w / 2 - tw / 2}
                  y={r.y + r.h + 7}
                  width={tw}
                  height={19}
                  rx={5}
                  className="fill-brand"
                />
                <text
                  x={r.x + r.w / 2}
                  y={r.y + r.h + 20.5}
                  textAnchor="middle"
                  className="fill-brand-fg font-sans text-[11px] font-medium"
                >
                  {tag}
                </text>
              </g>
            )
          })()}
      </svg>

      {/* frame name, Figma style: sits on the frame's top-left corner */}
      <div
        className="pointer-events-none absolute flex items-center gap-1.5 text-[11.5px] whitespace-nowrap text-fg-muted"
        style={{ left: frameAt.x, top: frameAt.y - 22 }}
      >
        <Frame className="size-3" />
        <span className="font-medium text-fg">{frameTitle}</span>
        <span className="text-fg-subtle">{frameMeta}</span>
      </div>

      {showMinimap && size.w > 0 && <Minimap scene={scene} view={view} setView={setView} size={size} />}
      {children}
    </div>
  )
}

function Minimap({
  scene,
  view,
  setView,
  size,
}: {
  scene: Scene
  view: View
  setView: (v: View) => void
  size: { w: number; h: number }
}) {
  const W = 184
  const H = 116
  // map the frame (with a margin) into the minimap; the viewport box is clipped to it
  const content = sceneBounds(scene, 60)
  const vp = { ...toWorld(view, { x: 0, y: 0 }), w: size.w / view.k, h: size.h / view.k }
  const x0 = content.x
  const y0 = content.y
  const x1 = content.x + content.w
  const y1 = content.y + content.h
  const s = Math.min(W / (x1 - x0), H / (y1 - y0))
  const ox = (W - (x1 - x0) * s) / 2 - x0 * s
  const oy = (H - (y1 - y0) * s) / 2 - y0 * s
  const m = (p: { x: number; y: number }) => ({ x: p.x * s + ox, y: p.y * s + oy })

  const jump = (e: ReactPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const wx = (e.clientX - r.left - ox) / s
    const wy = (e.clientY - r.top - oy) / s
    setView({ k: view.k, x: size.w / 2 - wx * view.k, y: size.h / 2 - wy * view.k })
  }

  return (
    <div
      className="absolute top-3 right-3 hidden overflow-hidden rounded-xl border border-line bg-surface/90 shadow-lg backdrop-blur md:block"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <svg
        width={W}
        height={H}
        overflow="hidden"
        className="block cursor-pointer"
        role="img"
        aria-label="Minimap. Click to move the view."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          jump(e)
        }}
        onPointerMove={(e) => e.buttons === 1 && jump(e)}
      >
        {(() => {
          const a = m(content)
          return (
            <rect
              x={a.x + 60 * s}
              y={a.y + 60 * s}
              width={(content.w - 120) * s}
              height={(content.h - 120) * s}
              rx={3}
              className="fill-bg-subtle stroke-line"
            />
          )
        })()}
        {scene.order.map((n) => {
          const p = m(n)
          return n.kind === 'input' ? (
            <rect
              key={n.id}
              x={p.x - 8}
              y={p.y - 1.5}
              width={9}
              height={3}
              rx={1}
              className="fill-fg-subtle/60"
            />
          ) : (
            <circle
              key={n.id}
              cx={p.x}
              cy={p.y}
              r={n.id === LAMP ? 2.6 : 1.5}
              className={n.id === LAMP ? 'fill-signal-hi' : 'fill-fg-subtle/70'}
            />
          )
        })}
        {(() => {
          const a = m(vp)
          return (
            <rect
              x={a.x}
              y={a.y}
              width={vp.w * s}
              height={vp.h * s}
              rx={2}
              className="fill-brand/10 stroke-brand"
              strokeWidth={1.2}
            />
          )
        })()}
      </svg>
    </div>
  )
}
