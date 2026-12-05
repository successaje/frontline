import { animate } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export type View = { x: number; y: number; k: number }
export type Box = { x: number; y: number; w: number; h: number }

export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 4
const clampK = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k))

/**
 * Infinite-canvas camera: world → screen is `screen = world * k + (x, y)`. Scroll pans, ⌘/Ctrl + scroll
 * and trackpad pinch zoom around the pointer, two-finger touch pinches. Animated moves for fit and
 * zoom buttons, instant ones for direct manipulation.
 */
export function useViewport(ref: RefObject<HTMLElement | null>) {
  const [view, setViewState] = useState<View>({ x: 0, y: 0, k: 1 })
  const viewRef = useRef(view)
  const anim = useRef<{ stop: () => void } | null>(null)

  const setView = useCallback((v: View | ((v: View) => View)) => {
    anim.current?.stop()
    const next = typeof v === 'function' ? v(viewRef.current) : v
    viewRef.current = next
    setViewState(next)
  }, [])

  const animateTo = useCallback((to: View, duration = 0.45) => {
    anim.current?.stop()
    const from = viewRef.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      viewRef.current = to
      setViewState(to)
      return
    }
    anim.current = animate(0, 1, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (t) => {
        const v = {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          k: from.k + (to.k - from.k) * t,
        }
        viewRef.current = v
        setViewState(v)
      },
    })
  }, [])

  const size = useCallback(() => {
    const r = ref.current?.getBoundingClientRect()
    return { w: r?.width ?? 0, h: r?.height ?? 0 }
  }, [ref])

  /** Zoom by a factor around a screen point (default: the centre). */
  const zoomBy = useCallback(
    (factor: number, at?: { x: number; y: number }, smooth = true) => {
      const v = viewRef.current
      const { w, h } = size()
      const p = at ?? { x: w / 2, y: h / 2 }
      const k = clampK(v.k * factor)
      const next = { k, x: p.x - ((p.x - v.x) / v.k) * k, y: p.y - ((p.y - v.y) / v.k) * k }
      if (smooth) animateTo(next, 0.25)
      else setView(next)
    },
    [animateTo, setView, size],
  )

  const zoomTo = useCallback((k: number) => zoomBy(k / viewRef.current.k), [zoomBy])

  /** Frame a world-space box with some breathing room. */
  const fit = useCallback(
    (box: Box, { pad = 48, bottom = 0, max = 1.6, smooth = true } = {}) => {
      const { w, h: full } = size()
      if (!w || !full) return
      const h = full - bottom // room kept free for floating chrome at the bottom
      const k = clampK(Math.min((w - pad * 2) / box.w, (h - pad * 2) / box.h, max))
      const next = { k, x: (w - box.w * k) / 2 - box.x * k, y: (h - box.h * k) / 2 - box.y * k }
      if (smooth) animateTo(next)
      else setView(next)
    },
    [animateTo, setView, size],
  )

  /** Bring a world point to the centre, keeping the zoom. */
  const centerOn = useCallback(
    (p: { x: number; y: number }) => {
      const { w, h } = size()
      const v = viewRef.current
      animateTo({ k: v.k, x: w / 2 - p.x * v.k, y: h / 2 - p.y * v.k }, 0.4)
    },
    [animateTo, size],
  )

  // keep the centre still when the canvas is resized (panels, drawers, the window)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let prev = { w: el.clientWidth, h: el.clientHeight }
    const ro = new ResizeObserver(() => {
      const next = { w: el.clientWidth, h: el.clientHeight }
      if (prev.w && prev.h && next.w && next.h) {
        const dx = (next.w - prev.w) / 2
        const dy = (next.h - prev.h) / 2
        if (dx || dy) {
          const v = viewRef.current
          const moved = { ...v, x: v.x + dx, y: v.y + dy }
          viewRef.current = moved
          setViewState(moved)
        }
      }
      prev = next
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])

  // wheel: pan, or zoom with ⌘/Ctrl (trackpad pinch arrives as ctrl + wheel)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0055))
        zoomBy(factor, { x: e.clientX - r.left, y: e.clientY - r.top }, false)
      } else {
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY
        setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }))
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref, zoomBy, setView])

  // touch: one finger pans (handled by the caller's pan gesture), two fingers pinch
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const pts = new Map<number, { x: number; y: number }>()
    let last: { d: number; mx: number; my: number } | null = null
    const metrics = () => {
      const [a, b] = [...pts.values()]
      if (!a || !b) return null
      const r = el.getBoundingClientRect()
      return {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        mx: (a.x + b.x) / 2 - r.left,
        my: (a.y + b.y) / 2 - r.top,
      }
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      last = pts.size === 2 ? metrics() : null
    }
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.size !== 2 || !last) return
      const m = metrics()
      if (!m) return
      const v = viewRef.current
      const k = clampK(v.k * (m.d / last.d))
      setView({
        k,
        x: m.mx - ((last.mx - v.x) / v.k) * k,
        y: m.my - ((last.my - v.y) / v.k) * k,
      })
      last = m
    }
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId)
      last = pts.size === 2 ? metrics() : null
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [ref, setView])

  return { view, viewRef, setView, animateTo, zoomBy, zoomTo, fit, centerOn }
}

export const toScreen = (v: View, p: { x: number; y: number }) => ({ x: p.x * v.k + v.x, y: p.y * v.k + v.y })
export const toWorld = (v: View, p: { x: number; y: number }) => ({
  x: (p.x - v.x) / v.k,
  y: (p.y - v.y) / v.k,
})
