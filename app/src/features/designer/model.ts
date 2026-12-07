import { layout, type Circuit, type LayoutNode } from '@/lib/circuit'
import type { Box } from './viewport'

/** The output lamp is drawn as a node of its own so it can be selected and moved. */
export const LAMP = -1

/** Node geometry, in world units. Inputs are cards whose port sits on their right edge; gates are
 * IEEE-style symbols centred on (x, y); the release is a card whose port sits on its left edge. */
export const INPUT_W = 196
export const INPUT_H = 44
export const OUT_W = 176
export const OUT_H = 60
const COL = 128
const ROW = 66

export type NodeKind = LayoutNode['kind'] | 'output'

export interface SceneNode {
  id: number
  kind: NodeKind
  layer: number
  x: number
  y: number
  /** wires drawn into this node */
  from: number[]
  /** nodes this one feeds */
  to: number[]
  /** short name: inputs by label, gates g1…gN, the lamp “Release” */
  name: string
}

export interface Scene {
  nodes: Map<number, SceneNode>
  order: SceneNode[]
  layers: number
  output: number
  firstGate: number
}

export type Offsets = Record<number, { dx: number; dy: number }>

/** `compact` tightens the columns and rows for diagrams embedded in cards. */
export function buildScene(c: Circuit, labels: string[], offsets: Offsets, { compact = false } = {}): Scene {
  const lay = layout(c, {
    col: compact ? 92 : COL,
    row: compact ? 56 : ROW,
    padX: INPUT_W + (compact ? 20 : 24),
    padY: compact ? 30 : 48,
  })
  const firstGate = 2 + c.nIn
  const nodes = new Map<number, SceneNode>()
  for (const n of lay.order) {
    const o = offsets[n.signal]
    nodes.set(n.signal, {
      id: n.signal,
      kind: n.kind,
      layer: n.layer,
      x: n.x + (o?.dx ?? 0),
      y: n.y + (o?.dy ?? 0),
      from: n.from,
      to: [],
      name:
        n.kind === 'input' ? (labels[n.signal - 2] ?? `in${n.signal - 2}`) : `g${n.signal - firstGate + 1}`,
    })
  }
  const out = nodes.get(lay.output)!
  const lo = offsets[LAMP]
  const outBase = lay.nodes.get(lay.output)!
  nodes.set(LAMP, {
    id: LAMP,
    kind: 'output',
    layer: out.layer + 1,
    x: outBase.x + (compact ? 56 : 72) + (lo?.dx ?? 0),
    y: outBase.y + (lo?.dy ?? 0),
    from: [lay.output],
    to: [],
    name: 'Release',
  })
  for (const n of nodes.values()) for (const f of n.from) nodes.get(f)?.to.push(n.id)
  const order = [...nodes.values()].sort((a, b) => a.layer - b.layer || a.y - b.y)
  return { nodes, order, layers: lay.layers + 1, output: lay.output, firstGate }
}

/** Where a wire leaves a node and where it enters one. */
export function outPoint(n: SceneNode) {
  return { x: n.x + (n.kind === 'input' ? 6 : n.kind === 'not' ? 13 : 18), y: n.y }
}
export function inPoint(n: SceneNode, k: number) {
  if (n.kind === 'output') return { x: n.x - 6, y: n.y }
  if (n.kind === 'not') return { x: n.x - 23, y: n.y }
  return { x: n.x - 25, y: n.y + (k === 0 ? -7 : 7) }
}

export function wirePath(a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = Math.max(24, Math.abs(b.x - a.x) * 0.5)
  return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`
}

export function bbox(n: SceneNode): Box {
  switch (n.kind) {
    case 'input':
      return { x: n.x - INPUT_W, y: n.y - INPUT_H / 2, w: INPUT_W + 6, h: INPUT_H }
    case 'nand':
      return { x: n.x - 26, y: n.y - 17, w: 46, h: 34 }
    case 'not':
      return { x: n.x - 24, y: n.y - 15, w: 40, h: 30 }
    case 'output':
      return { x: n.x - 6, y: n.y - OUT_H / 2, w: OUT_W + 6, h: OUT_H }
  }
}

export function sceneBounds(scene: Scene, pad = 28): Box {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const n of scene.nodes.values()) {
    const b = bbox(n)
    x0 = Math.min(x0, b.x)
    y0 = Math.min(y0, b.y)
    x1 = Math.max(x1, b.x + b.w)
    // leave room for gate names under the symbols
    y1 = Math.max(y1, b.y + b.h + (n.kind === 'nand' || n.kind === 'not' ? 14 : 0))
  }
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 }
}

/** Everything upstream of a node: the inputs and gates that decide it. */
export function upstream(scene: Scene, id: number) {
  const seen = new Set<number>([id])
  const stack = [id]
  while (stack.length) {
    for (const f of scene.nodes.get(stack.pop()!)?.from ?? [])
      if (!seen.has(f)) {
        seen.add(f)
        stack.push(f)
      }
  }
  return seen
}

/** Everything downstream of a node, up to the release lamp. */
export function downstream(scene: Scene, id: number) {
  const seen = new Set<number>([id])
  const stack = [id]
  while (stack.length) {
    for (const t of scene.nodes.get(stack.pop()!)?.to ?? [])
      if (!seen.has(t)) {
        seen.add(t)
        stack.push(t)
      }
  }
  return seen
}
