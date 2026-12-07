import { useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

/**
 * The brand's signature visual: circuit traces converge on the gate. Approved releases flow in as
 * blue and green signals and are accepted; red threats travel the same wires and are stopped at the
 * ring. Canvas 2D, DPR-aware, paused off-screen, a still frame under reduced motion.
 */

type Pt = { x: number; y: number }
type Trace = { pts: Pt[]; lens: number[]; total: number }
type Pulse = { t: Trace; d: number; speed: number; len: number; kind: 'ok' | 'brand' | 'threat' }

/** Light-on-dark glows in the dark theme; ink and saturated signals on the light one. */
const PALETTES = {
  dark: {
    pulses: { brand: [120, 150, 255], ok: [90, 225, 150], threat: [255, 104, 96] },
    blend: 'lighter',
    dot: 'rgba(255,255,255,0.045)',
    trace: ['rgba(255,255,255,0)', 'rgba(255,255,255,0.095)', 'rgba(160,180,255,0.22)'],
    via: 'rgba(255,255,255,0.12)',
    end: 'rgba(170,190,255,0.35)',
    ring: [160, 180, 255],
  },
  light: {
    pulses: { brand: [45, 100, 235], ok: [14, 160, 96], threat: [220, 60, 52] },
    blend: 'source-over',
    dot: 'rgba(20,30,50,0.07)',
    trace: ['rgba(20,30,50,0)', 'rgba(20,30,50,0.10)', 'rgba(45,100,235,0.30)'],
    via: 'rgba(20,30,50,0.16)',
    end: 'rgba(45,100,235,0.5)',
    ring: [45, 100, 235],
  },
} as const

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Orthogonal run, then a 45° approach: how a PCB trace would get there. */
function route(s: Pt, e: Pt): Pt[] {
  const dx = e.x - s.x
  const dy = e.y - s.y
  if (Math.abs(dx) >= Math.abs(dy)) return [s, { x: e.x - Math.sign(dx) * Math.abs(dy), y: s.y }, e]
  return [s, { x: s.x, y: e.y - Math.sign(dy) * Math.abs(dx) }, e]
}

function measure(pts: Pt[]): Trace {
  const lens = [0]
  for (let i = 1; i < pts.length; i++)
    lens.push(lens[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y))
  return { pts, lens, total: lens[lens.length - 1]! }
}

function at(t: Trace, d: number): Pt {
  const dd = Math.max(0, Math.min(t.total, d))
  let i = 1
  while (i < t.lens.length - 1 && t.lens[i]! < dd) i++
  const a = t.pts[i - 1]!
  const b = t.pts[i]!
  const seg = t.lens[i]! - t.lens[i - 1]! || 1
  const k = (dd - t.lens[i - 1]!) / seg
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

export function SignalField({
  className,
  hub = { x: 0.5, y: 0.32 },
  ring = 66,
  density = 1,
  seed = 7,
}: {
  className?: string
  hub?: { x: number; y: number }
  ring?: number
  density?: number
  seed?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduce = useReducedMotion()
  const { resolved } = useTheme()

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const stat = document.createElement('canvas')
    const sctx = stat.getContext('2d')!
    let w = 0
    let h = 0
    let dpr = 1
    let traces: Trace[] = []
    let pulses: Pulse[] = []
    let raf = 0
    let visible = true
    let last = performance.now()
    let flash = { ok: 0, threat: 0 }
    const rand = rng(seed)
    const P = PALETTES[resolved]

    const spawn = (warm = false): Pulse => {
      const t = traces[Math.floor(rand() * traces.length)]!
      const r = rand()
      const kind = r < 0.16 ? 'threat' : r < 0.55 ? 'ok' : 'brand'
      return {
        t,
        d: warm ? rand() * t.total : -rand() * 200,
        speed: 90 + rand() * 120,
        len: 70 + rand() * 90,
        kind,
      }
    }

    const layout = () => {
      const rect = canvas.getBoundingClientRect()
      w = rect.width
      h = rect.height
      if (!w || !h) return
      dpr = Math.min(2, window.devicePixelRatio || 1)
      for (const c of [canvas, stat]) {
        c.width = Math.round(w * dpr)
        c.height = Math.round(h * dpr)
      }
      const cx = w * hub.x
      const cy = h * hub.y
      const r = rng(seed)
      const n = Math.round((w < 700 ? 30 : 52) * density)
      traces = []
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.14
        const end = { x: cx + Math.cos(a) * ring, y: cy + Math.sin(a) * ring }
        const far = Math.max(w, h) * (0.45 + r() * 0.55)
        const a2 = a + (r() - 0.5) * 0.5
        const start = { x: cx + Math.cos(a2) * far, y: cy + Math.sin(a2) * far }
        traces.push(measure(route(start, end)))
      }
      // static layer: grid dots, traces, vias, rings
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      sctx.clearRect(0, 0, w, h)
      sctx.fillStyle = P.dot
      for (let x = 12; x < w; x += 26) for (let y = 12; y < h; y += 26) sctx.fillRect(x, y, 1, 1)
      sctx.lineWidth = 1
      sctx.lineCap = 'round'
      sctx.lineJoin = 'round'
      for (const t of traces) {
        const g = sctx.createLinearGradient(
          t.pts[0]!.x,
          t.pts[0]!.y,
          t.pts[t.pts.length - 1]!.x,
          t.pts[t.pts.length - 1]!.y,
        )
        g.addColorStop(0, P.trace[0])
        g.addColorStop(0.55, P.trace[1])
        g.addColorStop(1, P.trace[2])
        sctx.strokeStyle = g
        sctx.beginPath()
        t.pts.forEach((p, i) => (i ? sctx.lineTo(p.x, p.y) : sctx.moveTo(p.x, p.y)))
        sctx.stroke()
        const via = t.pts[1]!
        sctx.fillStyle = P.via
        sctx.fillRect(via.x - 1.5, via.y - 1.5, 3, 3)
        const end = t.pts[t.pts.length - 1]!
        sctx.fillStyle = P.end
        sctx.beginPath()
        sctx.arc(end.x, end.y, 1.6, 0, Math.PI * 2)
        sctx.fill()
      }
      pulses = Array.from({ length: Math.round((w < 700 ? 10 : 18) * density) }, () => spawn(true))
    }

    const drawPulse = (p: Pulse) => {
      const [r, g, b] = P.pulses[p.kind]
      const steps = 10
      for (let i = 0; i < steps; i++) {
        const d0 = p.d - p.len * (1 - i / steps)
        const d1 = p.d - p.len * (1 - (i + 1) / steps)
        if (d1 <= 0) continue
        const a = at(p.t, Math.max(0, d0))
        const bpt = at(p.t, d1)
        ctx.strokeStyle = `rgba(${r},${g},${b},${((i + 1) / steps) * 0.85})`
        ctx.lineWidth = 1.4 + (i / steps) * 0.8
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(bpt.x, bpt.y)
        ctx.stroke()
      }
      if (p.d > 0) {
        const head = at(p.t, p.d)
        const grad = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 9)
        grad.addColorStop(0, `rgba(${r},${g},${b},0.9)`)
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`)
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(head.x, head.y, 9, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const drawRings = () => {
      const cx = w * hub.x
      const cy = h * hub.y
      const rings: [number, string][] = [
        [ring, `rgba(${P.ring.join(',')},${0.22 + flash.ok * 0.4})`],
        [ring + 16, `rgba(${P.ring.join(',')},0.08)`],
      ]
      for (const [rad, color] of rings) {
        ctx.strokeStyle = color
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(cx, cy, rad, 0, Math.PI * 2)
        ctx.stroke()
      }
      if (flash.threat > 0.01) {
        ctx.strokeStyle = `rgba(${P.pulses.threat.join(',')},${flash.threat * 0.8})`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(cx, cy, ring + (1 - flash.threat) * 14, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    const render = (dt: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(stat, 0, 0, w, h)
      ctx.globalCompositeOperation = P.blend
      for (const p of pulses) {
        p.d += p.speed * dt
        drawPulse(p)
      }
      ctx.globalCompositeOperation = 'source-over'
      flash.ok = Math.max(0, flash.ok - dt * 1.6)
      flash.threat = Math.max(0, flash.threat - dt * 1.4)
      pulses = pulses.map((p) => {
        if (p.d - p.len < p.t.total) return p
        if (p.kind === 'threat') flash.threat = 1
        else flash.ok = Math.min(1, flash.ok + 0.5)
        return spawn()
      })
      drawRings()
    }

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (visible) render(dt)
      raf = requestAnimationFrame(loop)
    }

    layout()
    if (reduce) {
      render(0)
    } else {
      raf = requestAnimationFrame(loop)
    }
    const ro = new ResizeObserver(() => {
      layout()
      if (reduce) render(0)
    })
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => (visible = !!e?.isIntersecting && !document.hidden))
    io.observe(canvas)
    const onVis = () => (visible = !document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [hub.x, hub.y, ring, density, seed, reduce, resolved])

  return <canvas ref={ref} aria-hidden className={cn('pointer-events-none block h-full w-full', className)} />
}
