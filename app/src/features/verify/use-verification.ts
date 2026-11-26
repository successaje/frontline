import { AgreementRpc, type ChainError } from '@core/rpc.mjs'
import { RESOLVE_STEPS, resolveRelease, type ResolvedRelease, type StepId } from '@core/verify.mjs'
import { useQuery } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { NETWORK } from '@/config/network'

export type StepStatus = 'pending' | 'running' | 'done' | 'failed'
export interface StepState {
  id: StepId
  label: string
  status: StepStatus
  detail?: Record<string, unknown>
  at?: number
}

const fresh = (): StepState[] => RESOLVE_STEPS.map((s, i) => ({ ...s, status: i === 0 ? 'running' : 'pending' }))

export const STATUS_COPY: Record<string, { title: string; body: string }> = {
  'not-governed': {
    title: 'Not governed by Frontline',
    body: 'This circuit exists, but no Frontline gate holds it, so nothing stops a single key from changing the site.',
  },
  'no-such-token': { title: 'No such circuit', body: 'That processor has no circuit with this number.' },
  'no-such-cpu': { title: 'No such processor', body: 'X Layer has no TapeOut processor with this number.' },
  'no-release': { title: 'No approved release yet', body: 'The gate exists but its circuit has not approved a release.' },
  'manifest-missing': {
    title: 'Release not uploaded yet',
    body: 'The circuit approved a release, but its manifest has not been written to the container.',
  },
  'manifest-mismatch': {
    title: 'Manifest does not match',
    body: 'The manifest in the container differs from the hash the circuit approved. Treat this site as unverified.',
  },
  'store-changed': {
    title: 'Site store changed',
    body: 'The DeWEB site store runs code this client has not audited. Frontline refuses to read it until it is updated.',
  },
  'chain-disagreement': {
    title: 'RPC operators disagree',
    body: 'Two independent X Layer operators returned different data, so Frontline refuses to trust either.',
  },
  'rpc-unavailable': { title: 'Could not reach X Layer', body: 'Not enough independent RPC operators answered. Try again shortly.' },
  'not-configured': { title: 'Frontline is not deployed here yet', body: 'No FrontlineFactory is pinned for this network.' },
  'bad-name': { title: 'Not an X Layer name', body: 'Names look like 1.2.455.tape: circuit, area code 2, processor.' },
}

export function useVerification(name: string | null) {
  const [steps, setSteps] = useState<StepState[]>(fresh)
  const onStep = useCallback((id: StepId, detail: Record<string, unknown>) => {
    setSteps((prev) => {
      const i = prev.findIndex((s) => s.id === id)
      return prev.map((s, j) =>
        j === i ? { ...s, status: 'done', detail, at: performance.now() } : j === i + 1 ? { ...s, status: 'running' } : s,
      )
    })
  }, [])

  const query = useQuery<ResolvedRelease, ChainError>({
    queryKey: ['verify', NETWORK.key, name],
    enabled: !!name,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      setSteps(fresh())
      const rpc = new AgreementRpc({ nodes: NETWORK.nodes, minOperators: NETWORK.minOperators, pinLag: NETWORK.pinLag ?? 2 })
      try {
        return await resolveRelease(rpc, NETWORK, name!, { onStep })
      } catch (e) {
        setSteps((prev) => prev.map((s) => (s.status === 'running' ? { ...s, status: 'failed' } : s)))
        throw e
      }
    },
  })

  // a cached result renders every step as done
  const shown = query.isSuccess && steps.some((s) => s.status !== 'done') && !query.isFetching ? steps.map((s) => ({ ...s, status: 'done' as const })) : steps
  return { ...query, steps: shown }
}
