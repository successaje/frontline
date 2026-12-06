import { createConfig, createConnector, http } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { getAddress, numberToHex, type Address } from 'viem'
import { DEPLOYMENT, IS_FORK, RPC_URL, chain } from './network'

/**
 * Local-fork accounts. anvil impersonates them, so the browser never holds a private key: requests
 * are forwarded to the fork, which signs on their behalf. Only ever built for the local fork.
 */
function devAccount(role: string, address: Address) {
  const key = `frontline:dev:${role}`
  let impersonated = false
  const rpc = async (method: string, params: unknown[] = []) => {
    const res = await fetch(RPC_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
    })
    const j = (await res.json()) as {
      result?: unknown
      error?: { message: string; code: number; data?: unknown }
    }
    if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code, data: j.error.data })
    return j.result
  }
  const provider = {
    async request({ method, params }: { method: string; params?: unknown[] }) {
      if (method === 'eth_chainId') return numberToHex(chain.id)
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [address]
      if (method === 'wallet_switchEthereumChain') return null
      if (!impersonated) {
        await rpc('anvil_impersonateAccount', [address])
        impersonated = true
      }
      return rpc(method, params ?? [])
    },
    on() {},
    removeListener() {},
  }
  return createConnector((config) => ({
    id: `dev-${role.toLowerCase()}`,
    name: `${role} (dev)`,
    type: 'dev',
    async connect({ withCapabilities } = {}) {
      await rpc('anvil_impersonateAccount', [address])
      impersonated = true
      localStorage.setItem(key, '1')
      const a = getAddress(address)
      return {
        accounts: (withCapabilities ? [{ address: a, capabilities: {} }] : [a]) as never,
        chainId: chain.id,
      }
    },
    async disconnect() {
      localStorage.removeItem(key)
    },
    async getAccounts() {
      return [getAddress(address)]
    },
    async getChainId() {
      return chain.id
    },
    async getProvider() {
      return provider
    },
    async isAuthorized() {
      return localStorage.getItem(key) === '1'
    },
    async switchChain() {
      return chain
    },
    onAccountsChanged() {},
    onChainChanged() {},
    onDisconnect() {
      config.emitter.emit('disconnect')
    },
  }))
}

const devConnectors =
  IS_FORK && DEPLOYMENT
    ? [
        ...DEPLOYMENT.signers.map((s, i) =>
          devAccount(['Alice', 'Bob', 'Carol', 'Dave', 'Erin'][i] ?? `Signer ${i}`, s),
        ),
        ...DEPLOYMENT.guardians.map((g, i) => devAccount(i === 0 ? 'Guardian' : `Guardian ${i + 1}`, g)),
      ]
    : []

export const wagmiConfig = createConfig({
  chains: [chain],
  connectors: [injected(), ...devConnectors],
  multiInjectedProviderDiscovery: true,
  // receipts: the fork mines instantly and X Layer produces blocks every second or so; the 4 s
  // default made every confirmed transaction feel slow
  pollingInterval: IS_FORK ? 250 : 1_500,
  transports: { [chain.id]: http(RPC_URL, { batch: { wait: 16 } }) },
})

declare module 'wagmi' {
  interface Register {
    config: typeof wagmiConfig
  }
}
