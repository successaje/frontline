import { decode, type NetRecord } from '@core/netlist.mjs'

/** A combinational (NAND-only) circuit in the Frontline input layout. */
export interface Circuit {
  nIn: number
  nOut: number
  gates: { a: number; b: number }[]
}

export function toCircuit(netlist: Uint8Array | string, nIn: number, nOut = 1): Circuit {
  const records = decode(netlist) as NetRecord[]
  const gates = records.map((r) => {
    if (r.op !== 'NAND') throw new Error('only NAND circuits can be drawn')
    return { a: r.a, b: r.b }
  })
  return { nIn, nOut, gates }
}

/** Every signal of one beat: 0, 1, the inputs, then each gate's output. */
export function signals(c: Circuit, inputs: number[]): Uint8Array {
  const s = new Uint8Array(2 + c.nIn + c.gates.length)
  s[1] = 1
  for (let i = 0; i < c.nIn; i++) s[2 + i] = inputs[i] ? 1 : 0
  c.gates.forEach((g, i) => {
    s[2 + c.nIn + i] = 1 - (s[g.a]! & s[g.b]!)
  })
  return s
}

export const output = (c: Circuit, inputs: number[]) => {
  const s = signals(c, inputs)
  return s[s.length - 1]!
}

export const bitsOf = (x: number, width: number) => Array.from({ length: width }, (_, i) => (x >> i) & 1)
export const indexOf = (bits: number[]) => bits.reduce((acc, b, i) => acc | ((b ? 1 : 0) << i), 0)

export interface LayoutNode {
  signal: number
  kind: 'input' | 'nand' | 'not'
  layer: number
  x: number
  y: number
  /** source signals drawn as wires (constants are folded into the glyph) */
  from: number[]
}

export interface Layout {
  nodes: Map<number, LayoutNode>
  order: LayoutNode[]
  layers: number
  width: number
  height: number
  output: number
}

/**
 * Layered drawing: inputs in column 0, each gate one column right of its deepest input, rows ordered
 * by the barycenter of their sources to keep wires short. NAND(x, 1) is drawn as an inverter.
 */
export function layout(c: Circuit, { col = 78, row = 42, padX = 112, padY = 28 } = {}): Layout {
  const first = 2 + c.nIn
  const layerOf = new Map<number, number>()
  const nodes = new Map<number, LayoutNode>()
  for (let i = 0; i < c.nIn; i++) {
    layerOf.set(2 + i, 0)
    nodes.set(2 + i, { signal: 2 + i, kind: 'input', layer: 0, x: 0, y: 0, from: [] })
  }
  c.gates.forEach((g, i) => {
    const sig = first + i
    const srcs = [g.a, g.b].filter((s) => s >= 2)
    const isNot = g.a === g.b || g.a === 1 || g.b === 1
    const from = isNot ? [srcs[0] ?? g.a] : [...new Set(srcs)]
    const layer = 1 + Math.max(0, ...from.map((s) => layerOf.get(s) ?? 0))
    layerOf.set(sig, layer)
    nodes.set(sig, { signal: sig, kind: isNot ? 'not' : 'nand', layer, x: 0, y: 0, from })
  })
  const layers = 1 + Math.max(0, ...[...layerOf.values()])
  const cols: number[][] = Array.from({ length: layers }, () => [])
  for (const n of nodes.values()) cols[n.layer]!.push(n.signal)

  // barycenter ordering, a few sweeps
  const pos = new Map<number, number>()
  cols.forEach((list) => list.forEach((s, i) => pos.set(s, i / Math.max(1, list.length - 1))))
  for (let sweep = 0; sweep < 4; sweep++) {
    for (let l = 1; l < layers; l++) {
      const list = cols[l]!
      const bary = (s: number) => {
        const f = nodes.get(s)!.from
        return f.length ? f.reduce((a, x) => a + (pos.get(x) ?? 0), 0) / f.length : 0.5
      }
      list.sort((a, b) => bary(a) - bary(b))
      list.forEach((s, i) => pos.set(s, i / Math.max(1, list.length - 1)))
    }
  }

  const tallest = Math.max(...cols.map((l) => l.length))
  const height = padY * 2 + (tallest - 1) * row
  cols.forEach((list, l) => {
    const offset = ((tallest - list.length) * row) / 2
    list.forEach((s, i) => {
      const n = nodes.get(s)!
      n.x = padX + l * col
      n.y = padY + offset + i * row
    })
  })
  const outputSig = first + c.gates.length - 1
  const width = padX + (layers - 1) * col + 120
  const order = [...nodes.values()].sort((a, b) => a.layer - b.layer || a.y - b.y)
  return { nodes, order, layers, width, height, output: outputSig }
}
