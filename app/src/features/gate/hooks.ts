import { parseName } from '@core/config.mjs'
import { analyze } from '@core/policy.mjs'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { encodeFunctionData, hexToBytes, parseAbi, type Address, type Hex } from 'viem'
import { useConnection, usePublicClient, useWriteContract } from 'wagmi'
import { circuitsAbi, factoryAbi, gateAbi, siteRegistryAbi } from '@/config/abi'
import { EXPLORER, NETWORK } from '@/config/network'
import { toCircuit, type Circuit } from '@/lib/circuit'
import { statusOf, type ProposalData, type StatusInfo } from '@/lib/proposals'

const tapeAbi = parseAbi([
  'function cpuCount() view returns (uint256)',
  'function cpuAt(uint256) view returns (address)',
  'function accountOf(address,uint256) view returns (address)',
  'function ownerOf(uint256) view returns (address)',
  'function isContainerLive(address) view returns (bool)',
])

export const gateKeys = {
  all: (gate?: Address) => ['gate', NETWORK.key, gate?.toLowerCase()] as const,
}

function usePc() {
  const pc = usePublicClient()
  if (!pc) throw new Error('no public client')
  return pc
}

/** Chain time, ticking every second. On a fork the chain clock can run ahead of the wall clock. */
export function useChainNow() {
  const pc = usePc()
  const { data: offset } = useQuery({
    queryKey: ['chain-offset', NETWORK.key],
    refetchInterval: 15_000,
    queryFn: async () => {
      const b = await pc.getBlock({ blockTag: 'latest' })
      return Number(b.timestamp) - Date.now() / 1000
    },
  })
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(t)
  }, [])
  return Math.floor(now + (offset ?? 0))
}

export interface GateIdentity {
  name: string
  cpu: Address
  cpuIndex: number
  circuitId: bigint
  container: Address
  holder: Address
  gate: Address | null
}

/** On-chain name -> processor, container and the gate that holds the circuit (if any). */
export function useGateIdentity(name: string | undefined) {
  const pc = usePc()
  return useQuery({
    queryKey: ['gate-identity', NETWORK.key, name],
    enabled: !!name,
    staleTime: 60_000,
    queryFn: async (): Promise<GateIdentity> => {
      const n = parseName(name!, NETWORK)
      if (!n) throw new Error(`${name} is not an X Layer on-chain name`)
      if (!NETWORK.frontlineFactory) throw new Error('Frontline is not deployed on this network yet')
      const count = await pc.readContract({ address: NETWORK.tapeFactory, abi: tapeAbi, functionName: 'cpuCount' })
      if (BigInt(n.cpuIndex) >= count) throw new Error(`Processor ${n.cpuIndex} does not exist`)
      const cpu = await pc.readContract({ address: NETWORK.tapeFactory, abi: tapeAbi, functionName: 'cpuAt', args: [BigInt(n.cpuIndex)] })
      const [container, holder] = await Promise.all([
        pc.readContract({ address: NETWORK.opener, abi: tapeAbi, functionName: 'accountOf', args: [cpu, n.id] }),
        pc.readContract({ address: cpu, abi: tapeAbi, functionName: 'ownerOf', args: [n.id] }).catch(() => null),
      ])
      if (!holder) throw new Error(`Circuit #${n.id} does not exist on processor ${n.cpuIndex}`)
      const isGate = await pc.readContract({
        address: NETWORK.frontlineFactory as Address,
        abi: factoryAbi,
        functionName: 'isGate',
        args: [holder],
      })
      return { name: n.canonical, cpu, cpuIndex: n.cpuIndex, circuitId: n.id, container, holder, gate: isGate ? holder : null }
    },
  })
}

export interface GateState {
  governed: boolean
  container: Address
  signers: readonly Address[]
  guardians: readonly Address[]
  uploaders: readonly Address[]
  delay: number
  policyCpu: Address
  policyId: bigint
  signerEpoch: number
  proposalCount: number
  releaseCount: number
  live: boolean
}

export function useGateState(gate: Address | null | undefined) {
  const pc = usePc()
  return useQuery({
    queryKey: [...gateKeys.all(gate ?? undefined), 'state'],
    enabled: !!gate,
    refetchInterval: 12_000,
    queryFn: async (): Promise<GateState> => {
      const c = { address: gate!, abi: gateAbi } as const
      const r = await pc.multicall({
        allowFailure: false,
        contracts: [
          { ...c, functionName: 'governed' },
          { ...c, functionName: 'container' },
          { ...c, functionName: 'signers' },
          { ...c, functionName: 'guardians' },
          { ...c, functionName: 'uploaders' },
          { ...c, functionName: 'delay' },
          { ...c, functionName: 'policyCpu' },
          { ...c, functionName: 'policyId' },
          { ...c, functionName: 'signerEpoch' },
          { ...c, functionName: 'proposalCount' },
          { ...c, functionName: 'releaseCount' },
        ],
      })
      const live = await pc
        .readContract({ address: NETWORK.domainBinding, abi: tapeAbi, functionName: 'isContainerLive', args: [r[1]] })
        .catch(() => false)
      return {
        governed: r[0],
        container: r[1],
        signers: r[2],
        guardians: r[3],
        uploaders: r[4],
        delay: Number(r[5]),
        policyCpu: r[6],
        policyId: r[7],
        signerEpoch: Number(r[8]),
        proposalCount: Number(r[9]),
        releaseCount: Number(r[10]),
        live,
      }
    },
  })
}

/** The policy circuit, read from chain and checked on every input. */
export function usePolicy(cpu: Address | undefined, id: bigint | undefined) {
  const pc = usePc()
  return useQuery({
    queryKey: ['policy', NETWORK.key, cpu, id?.toString()],
    enabled: !!cpu && id !== undefined,
    staleTime: Infinity,
    queryFn: async () => {
      const [netlist, info, name] = await Promise.all([
        pc.readContract({ address: cpu!, abi: circuitsAbi, functionName: 'netlist', args: [id!] }),
        pc.readContract({ address: cpu!, abi: circuitsAbi, functionName: 'circuitInfo', args: [id!] }),
        pc.readContract({ address: cpu!, abi: circuitsAbi, functionName: 'name' }).catch(() => ''),
      ])
      const [nIn, nOut, nState, gateCount] = info
      const circuit: Circuit = toCircuit(netlist, nIn, nOut)
      const report = nState === 0 ? analyze({ netlist, nIn, nOut }) : null
      return { netlist: netlist as Hex, nIn, nOut, nState, gateCount, circuit, report, processorName: name }
    },
  })
}

export interface ProposalView extends ProposalData {
  info: StatusInfo
}

export function useProposals(gate: Address | null | undefined, state: GateState | undefined, circuit: Circuit | null | undefined) {
  const pc = usePc()
  const now = useChainNow()
  const q = useQuery({
    queryKey: [...gateKeys.all(gate ?? undefined), 'proposals', state?.proposalCount],
    enabled: !!gate && !!state,
    refetchInterval: 12_000,
    queryFn: async (): Promise<ProposalData[]> => {
      if (!state!.proposalCount) return []
      const res = await pc.multicall({
        allowFailure: false,
        contracts: Array.from({ length: state!.proposalCount }, (_, i) => ({
          address: gate!,
          abi: gateAbi,
          functionName: 'proposal' as const,
          args: [BigInt(i)] as const,
        })),
      })
      return res.map((p, i) => ({
        id: i,
        proposer: p.proposer,
        proposedAt: Number(p.proposedAt),
        readyAt: Number(p.readyAt),
        executedAt: Number(p.executedAt),
        epoch: Number(p.epoch),
        approvals: Number(p.approvals),
        vetoed: p.vetoed,
        target: p.target,
        value: p.value,
        data: p.data,
      }))
    },
  })
  const data = useMemo<ProposalView[] | undefined>(
    () =>
      q.data && state
        ? q.data.map((p) => ({ ...p, info: statusOf(p, { now, epoch: state.signerEpoch, circuit: circuit ?? null, nSigners: state.signers.length }) })).reverse()
        : undefined,
    [q.data, state, circuit, now],
  )
  return { ...q, data, now }
}

export interface ReleaseView {
  index: number
  version: number
  manifestSha256: Hex
  uploadRoot: Hex
  approvedAt: number
  proposalId: number
  current: boolean
}

export function useReleases(gate: Address | null | undefined, state: GateState | undefined) {
  const pc = usePc()
  return useQuery({
    queryKey: [...gateKeys.all(gate ?? undefined), 'releases', state?.releaseCount],
    enabled: !!gate && !!state,
    queryFn: async (): Promise<ReleaseView[]> => {
      if (!state!.releaseCount) return []
      const [[currentIndexBig], list] = await Promise.all([
        pc.readContract({ address: gate!, abi: gateAbi, functionName: 'currentRelease' }),
        pc.multicall({
          allowFailure: false,
          contracts: Array.from({ length: state!.releaseCount }, (_, i) => ({
            address: gate!,
            abi: gateAbi,
            functionName: 'releaseAt' as const,
            args: [BigInt(i)] as const,
          })),
        }),
      ])
      const currentIndex = Number(currentIndexBig)
      return list
        .map((r, i) => ({
          index: i,
          version: Number(r.version),
          manifestSha256: r.manifestSha256,
          uploadRoot: r.uploadRoot,
          approvedAt: Number(r.approvedAt),
          proposalId: Number(r.proposalId),
          current: i === currentIndex,
        }))
        .reverse()
    },
  })
}

/** Which files of a release's manifest are already in the container, byte-exact. */
export function useUploadStatus(container: Address | undefined, files: { path: string; sha256: Hex; size?: number }[] | undefined) {
  const pc = usePc()
  return useQuery({
    queryKey: ['upload-status', NETWORK.key, container, files?.map((f) => f.sha256).join()],
    enabled: !!container && !!files?.length,
    refetchInterval: 15_000,
    queryFn: async () => {
      const res = await pc.multicall({
        allowFailure: true,
        contracts: files!.map((f) => ({
          address: NETWORK.siteRegistry,
          abi: siteRegistryAbi,
          functionName: 'fileInfo' as const,
          args: [container!, f.path] as const,
        })),
      })
      return files!.map((f, i) => {
        const r = res[i]
        const ok = r?.status === 'success' && r.result[2] === f.sha256 && (f.size === undefined || Number(r.result[0]) === f.size)
        return { ...f, uploaded: !!ok }
      })
    },
  })
}

export function useManifest(container: Address | undefined, version: number | undefined) {
  const pc = usePc()
  return useQuery({
    queryKey: ['manifest', NETWORK.key, container, version],
    enabled: !!container && !!version,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const bytes = await pc.readContract({
        address: NETWORK.siteRegistry,
        abi: siteRegistryAbi,
        functionName: 'read',
        args: [container!, `frontline/releases/${version}.json`],
      })
      return JSON.parse(new TextDecoder().decode(hexToBytes(bytes))) as import('@core/release-core.mjs').Manifest
    },
  })
}

/** The connected account's roles on this gate. */
export function useRole(state: GateState | undefined) {
  const { address } = useConnection()
  return useMemo(() => {
    const a = address?.toLowerCase()
    const signerIndex = a && state ? state.signers.findIndex((s) => s.toLowerCase() === a) : -1
    return {
      address,
      signerIndex,
      isSigner: signerIndex >= 0,
      isGuardian: !!a && !!state?.guardians.some((g) => g.toLowerCase() === a),
      isUploader: !!a && !!state?.uploaders.some((u) => u.toLowerCase() === a),
    }
  }, [address, state])
}

/** Sends a gate transaction with consistent pending/success/error toasts, then refreshes gate data. */
export function useGateWrite(gate: Address | null | undefined) {
  const write = useWriteContract()
  const pc = usePc()
  const qc = useQueryClient()
  const [pending, setPending] = useState<string | null>(null)
  const send = useCallback(
    async (
      label: string,
      functionName: 'propose' | 'approve' | 'revoke' | 'veto' | 'execute' | 'upload',
      args: readonly unknown[],
      { success }: { success?: string } = {},
    ) => {
      if (!gate) return null
      setPending(label)
      const id = toast.loading(label, { description: 'Confirm in your wallet' })
      try {
        const hash = await write.mutateAsync({ address: gate, abi: gateAbi, functionName, args } as never)
        toast.loading(label, { id, description: 'Waiting for X Layer to include it…' })
        const receipt = await pc.waitForTransactionReceipt({ hash })
        if (receipt.status !== 'success') throw new Error('The transaction reverted')
        toast.success(success ?? label, {
          id,
          description: EXPLORER ? undefined : `Block ${receipt.blockNumber}`,
          action: EXPLORER ? { label: 'View', onClick: () => window.open(`${EXPLORER}/tx/${hash}`, '_blank') } : undefined,
        })
        await qc.invalidateQueries({ queryKey: gateKeys.all(gate) })
        return receipt
      } catch (e) {
        const err = e as { shortMessage?: string; message: string }
        const msg = err.shortMessage ?? err.message
        if (/reject|denied/i.test(msg)) toast.dismiss(id)
        else toast.error(`${label} failed`, { id, description: msg.split('\n')[0] })
        return null
      } finally {
        setPending(null)
      }
    },
    [gate, write, pc, qc],
  )
  return { send, pending }
}

export const encodeGateCall = (functionName: Parameters<typeof encodeFunctionData<typeof gateAbi>>[0]['functionName'], args: readonly unknown[]) =>
  encodeFunctionData({ abi: gateAbi, functionName, args } as never)
