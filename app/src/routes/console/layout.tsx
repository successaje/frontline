import {
  AlertTriangle,
  ArrowUpRight,
  FileStack,
  LayoutDashboard,
  ListChecks,
  Settings2,
  Workflow,
} from 'lucide-react'
import { motion } from 'motion/react'
import { createContext, useContext } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router'
import type { Address } from 'viem'
import { LogoMark } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { Address as AddressView, CopyButton } from '@/components/ui/identity'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Container, EmptyState, Skeleton } from '@/components/ui/primitives'
import { EXPLORER, PINS, gateway } from '@/config/network'
import { signerName } from '@/features/gate/components'
import {
  useGateIdentity,
  useGateState,
  usePolicy,
  useProposals,
  useRole,
  type GateIdentity,
  type GateState,
  type ProposalView,
} from '@/features/gate/hooks'
import type { Circuit } from '@/lib/circuit'
import type { PolicyReport } from '@core/policy.mjs'
import { cn } from '@/lib/utils'

export interface ConsoleCtx {
  identity: GateIdentity
  gate: Address
  state: GateState
  circuit: Circuit | null
  report: PolicyReport | null
  proposals: ProposalView[] | undefined
  now: number
  role: ReturnType<typeof useRole>
  base: string
  label: string
}

const Ctx = createContext<ConsoleCtx | null>(null)
export function useConsole() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useConsole outside console layout')
  return c
}

const TABS = [
  { to: '', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: 'proposals', label: 'Proposals', icon: ListChecks },
  { to: 'releases', label: 'Releases', icon: FileStack },
  { to: 'policy', label: 'Policy', icon: Workflow },
  { to: 'settings', label: 'Settings', icon: Settings2 },
]

/** The console's shape while the gate loads: no layout jump, and no footer filling an empty page. */
function HeaderSkeleton() {
  return (
    <div aria-busy className="min-h-[calc(100svh-5rem)]">
      <span className="sr-only">Loading the gate</span>
      <div className="border-b border-line">
        <Container className="pt-8">
          <div className="flex items-center gap-4">
            <Skeleton className="size-12 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
          </div>
          <div className="mt-7 flex gap-6 pb-3">
            {[64, 80, 70, 52, 66].map((w, i) => (
              <Skeleton key={i} className="h-4" style={{ width: w }} />
            ))}
          </div>
        </Container>
      </div>
      <Container className="space-y-6 py-8">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[92px] rounded-xl" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </Container>
    </div>
  )
}

export default function ConsoleLayout() {
  const { name } = useParams()
  const id = useGateIdentity(name)
  const gate = id.data?.gate ?? null
  const st = useGateState(gate)
  const policy = usePolicy(st.data?.policyCpu, st.data?.policyId)
  const props = useProposals(gate, st.data, policy.data?.circuit)
  const role = useRole(st.data)
  const pin = PINS.find((p) => p.name === id.data?.name)

  if (id.isError)
    return (
      <Container className="py-20">
        <EmptyState
          icon={<AlertTriangle />}
          title="Could not open this gate"
          description={id.error.message}
          action={
            <Button asChild variant="secondary">
              <Link to="/console">Back to the console</Link>
            </Button>
          }
        />
      </Container>
    )
  if (id.data && !id.data.gate)
    return (
      <Container className="py-20">
        <EmptyState
          icon={<AlertTriangle />}
          title={`${id.data.name} is not governed by Frontline`}
          description={`The circuit is held by ${id.data.holder}, which is not a Frontline gate. Transfer the circuit to a gate to govern its releases.`}
          action={
            <Button asChild variant="secondary">
              <Link to="/docs#setup">How to set up a gate</Link>
            </Button>
          }
        />
      </Container>
    )
  if (!id.data || !st.data) return <HeaderSkeleton />

  const open =
    props.data?.filter((p) => ['ready', 'waiting', 'needs-approvals'].includes(p.info.status)).length ?? 0
  const label = pin?.label ?? id.data.name
  const ctx: ConsoleCtx = {
    identity: id.data,
    gate: gate!,
    state: st.data,
    circuit: policy.data?.circuit ?? null,
    report: policy.data?.report ?? null,
    proposals: props.data,
    now: props.now,
    role,
    base: `/console/${id.data.name}`,
    label,
  }

  return (
    <Ctx value={ctx}>
      <title>{`${label} · Console · Frontline`}</title>
      <div className="border-b border-line bg-bg-subtle/50">
        <Container className="pt-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface shadow-xs">
                <LogoMark className="size-7" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold tracking-tight">{label}</h1>
                  {st.data.governed ? (
                    <Badge tone="ok" size="sm" dot>
                      Governed
                    </Badge>
                  ) : (
                    <Badge tone="bad" size="sm" dot>
                      Not governed
                    </Badge>
                  )}
                  {role.isSigner && (
                    <Badge tone="brand" size="sm">
                      You: {signerName(role.signerIndex)}
                    </Badge>
                  )}
                  {role.isGuardian && (
                    <Badge tone="warn" size="sm">
                      You: guardian
                    </Badge>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-fg-muted">
                  <span className="inline-flex items-center gap-1 font-mono">
                    {id.data.name}
                    <CopyButton value={id.data.name} label="Copy on-chain name" />
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    Gate <AddressView value={gate!} explorer={EXPLORER} avatar={false} />
                  </span>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Tooltip content="Open the verified copy served from the DeWEB container">
                <Button asChild variant="secondary" size="sm">
                  <a href={gateway(id.data.name)} target="_blank" rel="noreferrer">
                    DeWEB copy <ArrowUpRight />
                  </a>
                </Button>
              </Tooltip>
              <Button asChild size="sm">
                <Link to={`${ctx.base}/releases/new`}>New release</Link>
              </Button>
            </div>
          </div>
          <nav aria-label="Gate sections" className="mt-6 -mb-px flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <NavLink
                key={t.label}
                to={t.to ? `${ctx.base}/${t.to}` : ctx.base}
                end={t.end}
                className={({ isActive }) =>
                  cn(
                    'relative inline-flex h-11 shrink-0 items-center gap-2 px-3 text-[13.5px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring [&_svg]:size-4',
                    isActive ? 'text-fg' : 'text-fg-muted hover:text-fg',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <t.icon />
                    {t.label}
                    {t.to === 'proposals' && open > 0 && (
                      <span className="tabular flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold text-brand-fg">
                        {open}
                      </span>
                    )}
                    {isActive && (
                      <motion.span
                        layoutId="console-tab"
                        className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-fg"
                        transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </Container>
      </div>
      <Container className="py-8">
        <Outlet />
      </Container>
    </Ctx>
  )
}
