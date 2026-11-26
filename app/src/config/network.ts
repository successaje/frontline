import { XLAYER_MAINNET, gatewayUrl, localFork, parseName, type Network } from '@core/config.mjs'
import { defineChain, type Address } from 'viem'
import pinsFile from '../../../extension/src/pins.json'

/** Written by contracts/script/Deploy.s.sol: deployments/196.json (mainnet), deployments/fork.json (local). */
export interface Deployment {
  chainId: number
  name: string
  processor: Address
  processorIndex: number
  circuitId: number
  container: Address
  frontlineFactory: Address
  gate: Address
  signers: Address[]
  guardians: Address[]
  delay: number
}

export interface Pin {
  origin: string
  name: string
  label?: string
}

const deployments = import.meta.glob<Deployment>('../../../deployments/*.json', { eager: true, import: 'default' })
const devConfigs = import.meta.glob<{ pins: Pin[] }>('../../../extension/src/dev-config.json', { eager: true, import: 'default' })
const findDeployment = (file: string) => Object.entries(deployments).find(([k]) => k.endsWith(`/${file}`))?.[1] ?? null

const forkDeployment = findDeployment('fork.json')
const mainnetDeployment = findDeployment('196.json')

export type NetworkMode = 'mainnet' | 'fork'
export const MODE: NetworkMode =
  (import.meta.env.VITE_NETWORK as NetworkMode | undefined) ?? (import.meta.env.DEV && forkDeployment ? 'fork' : 'mainnet')
export const IS_FORK = MODE === 'fork'

export const DEPLOYMENT: Deployment | null = IS_FORK ? forkDeployment : mainnetDeployment

const forkRpc = (import.meta.env.VITE_FORK_RPC as string | undefined) ?? 'http://127.0.0.1:8545'

export const NETWORK: Network = IS_FORK
  ? localFork({ rpc: forkRpc, frontlineFactory: DEPLOYMENT?.frontlineFactory ?? null })
  : {
      ...XLAYER_MAINNET,
      frontlineFactory:
        (pinsFile.frontlineFactory as string | null)?.toLowerCase() ?? DEPLOYMENT?.frontlineFactory.toLowerCase() ?? null,
    }

/** Domains pinned to on-chain names: the same list the extension ships with. */
export const PINS: Pin[] = [
  ...(pinsFile.sites as Pin[]),
  ...(IS_FORK ? Object.values(devConfigs).flatMap((c) => c.pins) : []),
]

export const EXPLORER: string | null = IS_FORK ? null : NETWORK.explorer
export const RPC_URL = NETWORK.nodes[0]!.url

export const chain = defineChain({
  id: NETWORK.chainId,
  name: NETWORK.name,
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: EXPLORER ? { default: { name: 'OKLink', url: EXPLORER } } : undefined,
  contracts: { multicall3: { address: '0xcA11bde05977b3631167028862bE2a173976CA11' } },
})

export const gateway = (name: string) => gatewayUrl(name, NETWORK)

/** Accepts "1.2.455.tape", "1.2.455", "tape://…", "app.example.com" or an https URL. */
export function resolveQuery(q: string): { name: string; pin: Pin | null } | { error: string } {
  const s = q.trim()
  if (!s) return { error: 'Enter a site address or an on-chain name.' }
  const n = parseName(s, NETWORK)
  if (n) return { name: n.canonical, pin: PINS.find((p) => p.name === n.canonical) ?? null }
  let host: string
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`)
    host = url.host.toLowerCase()
  } catch {
    return { error: 'That is not a site address or an on-chain name.' }
  }
  const pin = PINS.find((p) => new URL(p.origin).host.toLowerCase() === host)
  if (!pin) return { error: `${host} is not protected by Frontline yet.` }
  return { name: pin.name, pin }
}
