import { decodeFunctionData, type Address, type Hex } from 'viem'
import { gateAbi } from '@/config/abi'
import { output, type Circuit } from './circuit'
import { formatDuration, shortAddress } from './format'

export const EXECUTION_WINDOW = 14 * 24 * 3600

export interface ProposalData {
  id: number
  proposer: Address
  proposedAt: number
  readyAt: number
  executedAt: number
  epoch: number
  approvals: number
  vetoed: boolean
  target: Address
  value: bigint
  data: Hex
}

export type ProposalStatus = 'executed' | 'vetoed' | 'stale' | 'expired' | 'ready' | 'waiting' | 'needs-approvals'

export interface StatusInfo {
  status: ProposalStatus
  /** circuit inputs the gate would send right now */
  bits: number[]
  /** approvals still needed (needs-approvals) */
  missing?: number
  /** seconds until the delay passes (waiting / needs-approvals) */
  readyIn?: number
  /** seconds until the execution window closes (ready / waiting) */
  expiresIn?: number
}

export const isOpen = (s: ProposalStatus) => s === 'ready' || s === 'waiting' || s === 'needs-approvals'

export function inputBits(p: ProposalData, nSigners: number, now: number, delayOverride?: boolean) {
  const bits = Array.from({ length: nSigners }, (_, i) => (p.approvals >> i) & 1)
  bits.push(delayOverride ?? now >= p.readyAt ? 1 : 0, p.vetoed ? 1 : 0)
  return bits
}

/** Asks the policy circuit, exactly as the gate would, what this proposal still needs. */
export function statusOf(p: ProposalData, { now, epoch, circuit, nSigners }: { now: number; epoch: number; circuit: Circuit | null; nSigners: number }): StatusInfo {
  const bits = inputBits(p, nSigners, now)
  if (p.executedAt) return { status: 'executed', bits }
  if (p.vetoed) return { status: 'vetoed', bits }
  if (p.epoch !== epoch) return { status: 'stale', bits }
  if (now > p.readyAt + EXECUTION_WINDOW) return { status: 'expired', bits }
  const expiresIn = p.readyAt + EXECUTION_WINDOW - now
  const readyIn = Math.max(0, p.readyAt - now)
  if (!circuit) return { status: 'needs-approvals', bits, readyIn }
  if (output(circuit, bits)) return { status: 'ready', bits, expiresIn }
  const afterDelay = inputBits(p, nSigners, now, true)
  if (output(circuit, afterDelay)) return { status: 'waiting', bits, readyIn, expiresIn }
  // smallest number of extra approvals that would pass once the delay is over
  const free = Array.from({ length: nSigners }, (_, i) => i).filter((i) => !((p.approvals >> i) & 1))
  let missing: number | undefined
  for (let mask = 1; mask < 1 << free.length; mask++) {
    const add = free.filter((_, j) => (mask >> j) & 1)
    if (missing !== undefined && add.length >= missing) continue
    const b = [...afterDelay]
    for (const i of add) b[i] = 1
    if (output(circuit, b)) missing = add.length
  }
  return { status: 'needs-approvals', bits, missing, readyIn }
}

export const STATUS_META: Record<ProposalStatus, { label: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' | 'brand' }> = {
  ready: { label: 'Ready to execute', tone: 'ok' },
  waiting: { label: 'In delay', tone: 'warn' },
  'needs-approvals': { label: 'Needs approvals', tone: 'brand' },
  executed: { label: 'Executed', tone: 'neutral' },
  vetoed: { label: 'Vetoed', tone: 'bad' },
  stale: { label: 'Signers changed', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'neutral' },
}

export type Action =
  | { kind: 'release'; version: number; manifestSha256: Hex; uploadRoot: Hex }
  | { kind: 'rollback'; index: number }
  | { kind: 'setSigners'; signers: readonly Address[] }
  | { kind: 'setPolicy'; cpu: Address; id: bigint }
  | { kind: 'setDelay'; delay: number }
  | { kind: 'setGuardian'; who: Address; enabled: boolean }
  | { kind: 'setUploader'; who: Address; enabled: boolean }
  | { kind: 'call'; target: Address; value: bigint; data: Hex; fn?: string }

export function decodeAction(p: Pick<ProposalData, 'target' | 'value' | 'data'>, gate: Address): Action {
  if (p.target.toLowerCase() === gate.toLowerCase()) {
    try {
      const d = decodeFunctionData({ abi: gateAbi, data: p.data })
      const a = d.args as readonly unknown[]
      switch (d.functionName) {
        case 'release':
          return { kind: 'release', version: Number(a[0]), manifestSha256: a[1] as Hex, uploadRoot: a[2] as Hex }
        case 'rollback':
          return { kind: 'rollback', index: Number(a[0]) }
        case 'setSigners':
          return { kind: 'setSigners', signers: a[0] as Address[] }
        case 'setPolicy':
          return { kind: 'setPolicy', cpu: a[0] as Address, id: a[1] as bigint }
        case 'setDelay':
          return { kind: 'setDelay', delay: Number(a[0]) }
        case 'setGuardian':
          return { kind: 'setGuardian', who: a[0] as Address, enabled: a[1] as boolean }
        case 'setUploader':
          return { kind: 'setUploader', who: a[0] as Address, enabled: a[1] as boolean }
        default:
          return { kind: 'call', target: p.target, value: p.value, data: p.data, fn: d.functionName }
      }
    } catch {
      /* fall through */
    }
  }
  return { kind: 'call', target: p.target, value: p.value, data: p.data }
}

export function describeAction(a: Action): { title: string; detail: string } {
  switch (a.kind) {
    case 'release':
      return { title: `Release v${a.version}`, detail: `Publish a new frontend release (manifest ${a.manifestSha256.slice(0, 10)}…)` }
    case 'rollback':
      return { title: `Roll back to release #${a.index}`, detail: 'Make an earlier approved release current again' }
    case 'setSigners':
      return { title: 'Change signers', detail: `${a.signers.length} signers: ${a.signers.map((s) => shortAddress(s)).join(', ')}` }
    case 'setPolicy':
      return { title: 'Change the release rule', detail: `Policy circuit #${a.id} on ${shortAddress(a.cpu)}` }
    case 'setDelay':
      return { title: `Set the delay to ${formatDuration(a.delay)}`, detail: 'Applies to proposals made after it' }
    case 'setGuardian':
      return { title: `${a.enabled ? 'Add' : 'Remove'} guardian`, detail: shortAddress(a.who) }
    case 'setUploader':
      return { title: `${a.enabled ? 'Add' : 'Remove'} uploader`, detail: shortAddress(a.who) }
    case 'call':
      return { title: a.fn ? `Call ${a.fn}` : 'Contract call', detail: `To ${shortAddress(a.target)}${a.value ? ` with ${a.value} wei` : ''}` }
  }
}
