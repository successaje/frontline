import { ChevronDown, Copy, FlaskConical, LogOut, Wallet } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useConnect, useConnection, useConnectors, useDisconnect, type Connector } from 'wagmi'
import { Button } from '@/components/ui/button'
import { OkxWalletIcon } from '@/components/brand/ecosystem'
import { Identicon } from '@/components/ui/identity'
import { Dialog, DialogContent, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '@/components/ui/overlays'
import { Spinner } from '@/components/ui/primitives'
import { IS_FORK } from '@/config/network'
import { shortAddress } from '@/lib/format'
import { cn } from '@/lib/utils'

function ConnectorIcon({ connector }: { connector: Connector }) {
  if (connector.icon) return <img src={connector.icon} alt="" className="size-7 rounded-md" />
  if (connector.type === 'dev')
    return (
      <span className="flex size-7 items-center justify-center rounded-md bg-warn-soft text-warn">
        <FlaskConical className="size-4" />
      </span>
    )
  return (
    <span className="flex size-7 items-center justify-center rounded-md bg-surface-sunken text-fg-muted">
      <Wallet className="size-4" />
    </span>
  )
}

export function ConnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const connectors = useConnectors()
  const connect = useConnect()
  const [pending, setPending] = useState<string | null>(null)
  const wallets = connectors.filter((c) => c.type !== 'dev')
  const discovered = wallets.filter((c) => c.id !== 'injected')
  // the generic injected connector only helps when a provider exists but didn't announce itself (EIP-6963)
  const hasInjected = typeof window !== 'undefined' && 'ethereum' in window && !!(window as { ethereum?: unknown }).ethereum
  const shown = discovered.length ? discovered : hasInjected ? wallets : []
  const dev = connectors.filter((c) => c.type === 'dev')

  async function go(c: Connector) {
    setPending(c.uid)
    try {
      await connect.mutateAsync({ connector: c })
      onOpenChange(false)
    } catch (e) {
      const msg = (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error).message
      if (!/reject|denied/i.test(msg)) toast.error('Could not connect', { description: msg })
    } finally {
      setPending(null)
    }
  }

  const Row = ({ c, hint }: { c: Connector; hint?: string }) => (
    <button
      type="button"
      onClick={() => go(c)}
      disabled={!!pending}
      className="group flex w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left transition-[border-color,background-color] outline-none hover:border-line-strong hover:bg-bg-subtle focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-60"
    >
      <ConnectorIcon connector={c} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{c.name}</span>
        {hint && <span className="block truncate font-mono text-[11px] text-fg-subtle">{hint}</span>}
      </span>
      {pending === c.uid && <Spinner className="text-fg-muted" />}
    </button>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Connect a wallet" description="Frontline never asks for keys. Signers and guardians sign proposals in their own wallet.">
        <div className="grid gap-2">
          {shown.length ? (
            shown.map((c) => <Row key={c.uid} c={c} />)
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line px-4 py-6 text-center text-[13px] text-fg-muted">
              <OkxWalletIcon className="size-9" />
              <p>
                No browser wallet found. Install{' '}
                <a href="https://web3.okx.com/download" target="_blank" rel="noreferrer" className="font-medium text-fg underline-offset-2 hover:underline">
                  OKX Wallet
                </a>{' '}
                or another EIP-1193 wallet.
              </p>
            </div>
          )}
        </div>
        {IS_FORK && dev.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 flex items-center gap-2 text-xs font-medium text-fg-muted">
              <FlaskConical className="size-3.5 text-warn" /> Local fork accounts
            </p>
            <div className="grid gap-2">
              {dev.map((c) => (
                <Row key={c.uid} c={c} hint="impersonated by anvil, no key in the browser" />
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function WalletButton({ className }: { className?: string }) {
  const { address, connector, status } = useConnection()
  const disconnect = useDisconnect()
  const [open, setOpen] = useState(false)

  if (!address)
    return (
      <>
        <Button size="sm" className={className} onClick={() => setOpen(true)} loading={status === 'reconnecting'}>
          Connect
        </Button>
        <ConnectDialog open={open} onOpenChange={setOpen} />
      </>
    )

  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="secondary" size="sm" className={cn('gap-2 pl-1.5', className)}>
          <Identicon value={address} size={20} />
          <span className="font-mono text-[12.5px]">{shortAddress(address, 5, 4)}</span>
          <ChevronDown className="text-fg-subtle" />
        </Button>
      </MenuTrigger>
      <MenuContent className="w-60">
        <MenuLabel>Connected with {connector?.name ?? 'wallet'}</MenuLabel>
        <MenuItem
          onSelect={() => {
            void navigator.clipboard.writeText(address)
            toast.success('Address copied')
          }}
        >
          <Copy /> Copy address
        </MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={() => disconnect.mutate()}>
          <LogOut /> Disconnect
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
