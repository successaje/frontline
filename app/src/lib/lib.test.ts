import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { compilePolicy, specPredicate } from '@core/policy.mjs'
import { encodeFunctionData, type Address } from 'viem'
import { gateAbi } from '@/config/abi'
import { makeBundle, diffManifests, externalRefs, stripRoot } from '@/features/release/bundle'
import { bitsOf, layout, output, toCircuit } from './circuit'
import { formatBytes, formatDuration, relativeTime, shortAddress } from './format'
import { decodeAction, describeAction, statusOf, type ProposalData } from './proposals'

const GATE = '0x00000000000000000000000000000000000000aa' as Address
const compiled = compilePolicy({ signers: 3, threshold: 2 })
const circuit = toCircuit(compiled.netlist, compiled.nIn)

describe('circuit', () => {
  it('evaluates exactly like the spec on every input', () => {
    const want = specPredicate({ signers: 3, threshold: 2 })
    for (let x = 0; x < 32; x++) expect(output(circuit, bitsOf(x, 5))).toBe(want(bitsOf(x, 5)))
  })
  it('lays out inputs first and the output gate last', () => {
    const l = layout(circuit)
    const inputs = [...l.nodes.values()].filter((n) => n.kind === 'input')
    expect(inputs).toHaveLength(5)
    expect(inputs.every((n) => n.layer === 0)).toBe(true)
    expect(l.nodes.get(l.output)!.layer).toBe(l.layers - 1)
    for (const n of l.nodes.values()) for (const s of n.from) expect(l.nodes.get(s)!.layer).toBeLessThan(n.layer)
  })
})

describe('proposal status comes from the circuit', () => {
  const base: ProposalData = {
    id: 0,
    proposer: GATE,
    proposedAt: 1000,
    readyAt: 1000 + 172800,
    executedAt: 0,
    epoch: 1,
    approvals: 0b001,
    vetoed: false,
    target: GATE,
    value: 0n,
    data: '0x',
  }
  const at = (p: Partial<ProposalData>, now: number) => statusOf({ ...base, ...p }, { now, epoch: 1, circuit, nSigners: 3 })

  it('one approval needs one more', () => {
    const s = at({}, 2000)
    expect(s.status).toBe('needs-approvals')
    expect(s.missing).toBe(1)
    expect(s.bits).toEqual([1, 0, 0, 0, 0])
  })
  it('two approvals wait for the delay, then are ready', () => {
    expect(at({ approvals: 0b011 }, 2000).status).toBe('waiting')
    expect(at({ approvals: 0b011 }, 2000).readyIn).toBe(172800 - 1000)
    expect(at({ approvals: 0b011 }, 1000 + 172800).status).toBe('ready')
  })
  it('all three skip the delay; a veto beats everything', () => {
    expect(at({ approvals: 0b111 }, 2000).status).toBe('ready')
    expect(at({ approvals: 0b111, vetoed: true }, 2000).status).toBe('vetoed')
  })
  it('expires, goes stale on signer rotation, and stays executed', () => {
    expect(at({ approvals: 0b011 }, 1000 + 172800 + 15 * 86400).status).toBe('expired')
    expect(statusOf(base, { now: 2000, epoch: 2, circuit, nSigners: 3 }).status).toBe('stale')
    expect(at({ executedAt: 5000 }, 9e9).status).toBe('executed')
  })
})

describe('actions decode into plain language', () => {
  it('release', () => {
    const data = encodeFunctionData({ abi: gateAbi, functionName: 'release', args: [7n, `0x${'ab'.repeat(32)}`, `0x${'cd'.repeat(32)}`] })
    const a = decodeAction({ target: GATE, value: 0n, data }, GATE)
    expect(a).toMatchObject({ kind: 'release', version: 7 })
    expect(describeAction(a).title).toBe('Release v7')
  })
  it('delay and guardians', () => {
    const d = decodeAction({ target: GATE, value: 0n, data: encodeFunctionData({ abi: gateAbi, functionName: 'setDelay', args: [86400] }) }, GATE)
    expect(describeAction(d).title).toBe('Set the delay to 24 hours')
    const g = decodeAction({ target: GATE, value: 0n, data: encodeFunctionData({ abi: gateAbi, functionName: 'setGuardian', args: [GATE, false] }) }, GATE)
    expect(describeAction(g).title).toBe('Remove guardian')
  })
  it('calls to other contracts stay opaque', () => {
    const a = decodeAction({ target: '0x00000000000000000000000000000000000000bb', value: 5n, data: '0x12345678' }, GATE)
    expect(a.kind).toBe('call')
  })
})

describe('the browser builds the same release as the CLI', () => {
  const site = join(process.cwd(), '../demo/site')
  const walk = (d: string): string[] => readdirSync(d).flatMap((n: string) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
  const files = walk(site).map((p) => ({ path: relative(site, p), data: new Uint8Array(readFileSync(p)) }))

  it('matches the manifest hash and upload root `frontline build` produces', async () => {
    const b = await makeBundle(files, { name: 'DemoSwap', version: 1, origins: ['http://localhost:5173'] })
    // reference values printed by: node cli/frontline.mjs build demo/site --name DemoSwap --version 1 --origin http://localhost:5173
    expect(b.manifestSha256).toBe('0xdd3811403fc25a8ebec800f44564d4ed44c9634c73f2f7c56c72eadf85b031be')
    expect(b.uploadRoot).toBe('0xdedec7600f16caf874b6bb97e22b66b6f8988df690fe045585298760a08c9501')
  })
  it('strips the picked folder name and diffs releases', async () => {
    expect(stripRoot([{ path: 'dist/index.html', data: new Uint8Array([1]) }, { path: 'dist/a.js', data: new Uint8Array([2]) }]).map((f) => f.path)).toEqual(['index.html', 'a.js'])
    const a = await makeBundle(files, { name: 'x', version: 1, origins: [] })
    const changed = files.map((f) => (f.path.endsWith('.css') ? { ...f, data: new Uint8Array([...f.data, 32]) } : f))
    const b = await makeBundle(changed, { name: 'x', version: 2, origins: [] })
    expect(diffManifests(a.manifest, b.manifest)).toMatchObject({ changed: ['/assets/style.7c1e04.css'], added: [], removed: [] })
    expect(externalRefs(a.files)).toEqual([])
  })
})

describe('format', () => {
  it('durations read naturally', () => {
    expect(formatDuration(172800)).toBe('48 hours')
    expect(formatDuration(7 * 86400)).toBe('7 days')
    expect(formatDuration(5400)).toBe('1 hour 30 minutes')
    expect(formatDuration(0)).toBe('no delay')
    expect(formatDuration(90061, { compact: true, parts: 3 })).toBe('25h 1m 1s')
  })
  it('addresses, sizes and relative times', () => {
    expect(shortAddress('0x1234567890abcdef1234567890abcdef12345678')).toBe('0x1234…5678')
    expect(formatBytes(955)).toBe('955 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(relativeTime(100, 160)).toBe('1 minute ago')
    expect(relativeTime(7300, 100)).toBe('in 2 hours')
  })
})
