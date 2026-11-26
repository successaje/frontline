import { ArrowLeft, Ban, Check, CircleCheck, CircleDot, Clock, Code2, Gavel, Play, Undo2, Upload, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useReadContract } from 'wagmi'
import { WalletButton } from '@/components/layout/wallet'
import { Button } from '@/components/ui/button'
import { Address, CopyButton, Hash } from '@/components/ui/identity'
import { Reveal } from '@/components/ui/motion'
import { Dialog, DialogClose, DialogContent, Tooltip } from '@/components/ui/overlays'
import { Badge, Card, CardBody, CardHeader, EmptyState, Skeleton } from '@/components/ui/primitives'
import { gateAbi } from '@/config/abi'
import { EXPLORER } from '@/config/network'
import { CircuitDiagram } from '@/features/circuit/circuit-diagram'
import { inputLabels } from '@/features/circuit/circuit-panels'
import { StatusBadge, TimeAgo, signerName } from '@/features/gate/components'
import { useGateWrite, useReleases } from '@/features/gate/hooks'
import { useReleaseHealth } from '@/features/gate/release-health'
import { output } from '@/lib/circuit'
import { absoluteTime, formatDuration } from '@/lib/format'
import { EXECUTION_WINDOW, decodeAction, describeAction, isOpen, type Action } from '@/lib/proposals'
import { cn } from '@/lib/utils'
import { useConsole } from './layout'

function ActionDetails({ a }: { a: Action }) {
  const row = (k: string, v: ReactNode) => (
    <>
      <dt className="text-fg-muted">{k}</dt>
      <dd className="min-w-0">{v}</dd>
    </>
  )
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-[13px]">
      {a.kind === 'release' && (
        <>
          {row('Version', <span className="font-medium">v{a.version}</span>)}
          {row('Manifest SHA-256', <Hash value={a.manifestSha256} />)}
          {row('Upload root', <Hash value={a.uploadRoot} />)}
        </>
      )}
      {a.kind === 'rollback' && row('Release index', `#${a.index}`)}
      {a.kind === 'setSigners' &&
        row(
          'New signers',
          <div className="space-y-1.5">
            {a.signers.map((s) => (
              <div key={s}>
                <Address value={s} explorer={EXPLORER} />
              </div>
            ))}
          </div>,
        )}
      {a.kind === 'setPolicy' && (
        <>
          {row('Processor', <Address value={a.cpu} explorer={EXPLORER} />)}
          {row('Circuit', `#${a.id}`)}
        </>
      )}
      {a.kind === 'setDelay' && row('New delay', formatDuration(a.delay))}
      {(a.kind === 'setGuardian' || a.kind === 'setUploader') && (
        <>
          {row('Address', <Address value={a.who} explorer={EXPLORER} />)}
          {row('Change', a.enabled ? 'Add' : 'Remove')}
        </>
      )}
      {a.kind === 'call' && row('Target', <Address value={a.target} explorer={EXPLORER} />)}
    </dl>
  )
}

function Step({ done, active, icon, title, time }: { done: boolean; active?: boolean; icon: ReactNode; title: string; time: ReactNode }) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      <span className="absolute top-7 bottom-0 left-[13px] w-px bg-line last:hidden" aria-hidden />
      <span
        className={cn(
          'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border [&_svg]:size-3.5',
          done ? 'border-ok bg-ok text-white' : active ? 'border-warn-line bg-warn-soft text-warn' : 'border-line bg-surface text-fg-subtle',
        )}
      >
        {icon}
      </span>
      <div className="pt-0.5">
        <p className="text-[13.5px] font-medium">{title}</p>
        <p className="text-[12.5px] text-fg-muted">{time}</p>
      </div>
    </li>
  )
}

function Confirm({
  open,
  onOpenChange,
  title,
  body,
  confirm,
  tone = 'primary',
  onConfirm,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  body: ReactNode
  confirm: string
  tone?: 'primary' | 'danger'
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={body}>
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            variant={tone}
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
          >
            {confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function ProposalPage() {
  const c = useConsole()
  const { id } = useParams()
  const p = c.proposals?.find((x) => x.id === Number(id))
  const { send, pending } = useGateWrite(c.gate)
  const [confirm, setConfirm] = useState<'veto' | 'execute' | null>(null)
  const labels = useMemo(() => inputLabels(c.state.signers.map((_, i) => signerName(i))), [c.state.signers])
  // what-if inputs are dropped as soon as the proposal's real inputs change
  const [whatIfState, setWhatIfState] = useState<{ key: string; bits: number[] } | null>(null)
  const realKey = p?.info.bits.join() ?? ''
  const whatIf = whatIfState?.key === realKey ? whatIfState.bits : null
  const setWhatIf = (next: number[] | null | ((cur: number[] | null) => number[] | null)) => {
    const v = typeof next === 'function' ? next(whatIf) : next
    setWhatIfState(v ? { key: realKey, bits: v } : null)
  }

  const releases = useReleases(c.gate, c.state)
  const live = releases.data?.find((r) => r.current)
  const liveHealth = useReleaseHealth(c.state.container, live?.version, live?.manifestSha256)

  const onChain = useReadContract({
    address: c.gate,
    abi: gateAbi,
    functionName: 'isApproved',
    args: [BigInt(id ?? 0)],
    query: { enabled: !!p && isOpen(p.info.status), refetchInterval: 12_000 },
  })

  if (!c.proposals)
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  if (!p)
    return (
      <EmptyState
        title={`Proposal #${id} not found`}
        action={
          <Button asChild variant="secondary">
            <Link to={`${c.base}/proposals`}>All proposals</Link>
          </Button>
        }
      />
    )

  const action = decodeAction(p, c.gate)
  const { title, detail } = describeAction(action)
  const open = isOpen(p.info.status)
  const mine = c.role.isSigner ? ((p.approvals >> c.role.signerIndex) & 1) === 1 : false
  const bits = whatIf ?? p.info.bits
  const localOut = c.circuit ? output(c.circuit, p.info.bits) : null
  const agrees = open && onChain.data !== undefined && localOut !== null ? onChain.data === (localOut === 1) : null
  const approvedCount = c.state.signers.filter((_, i) => (p.approvals >> i) & 1).length

  return (
    <div className="space-y-6">
      <title>{`#${p.id} ${title} · ${c.label} · Frontline`}</title>
      <Link to={`${c.base}/proposals`} className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted transition-colors hover:text-fg">
        <ArrowLeft className="size-3.5" /> All proposals
      </Link>
      <Reveal y={6} className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[14px] text-fg-subtle">#{p.id}</span>
            <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
            <StatusBadge p={p} />
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[13.5px] text-fg-muted">
            {detail}. Proposed <TimeAgo ts={p.proposedAt} now={c.now} /> by <Address value={p.proposer} copy={false} className="mx-0.5" />
          </p>
        </div>
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Reveal>
            <Card className="overflow-hidden">
              <CardHeader
                title="What the circuit sees"
                description={
                  whatIf
                    ? 'What-if mode: these are not the proposal’s real inputs.'
                    : open
                      ? 'The exact bits FrontlineGate sends to the policy circuit’s eval right now.'
                      : 'The approvals recorded on chain, as the policy circuit evaluates them.'
                }
                action={
                  whatIf ? (
                    <Button variant="soft" size="xs" onClick={() => setWhatIf(null)}>
                      <Undo2 /> Back to real inputs
                    </Button>
                  ) : agrees !== null ? (
                    <Tooltip content="The gate’s own isApproved(), evaluated by the processor on X Layer, matches this drawing.">
                      <Badge tone={agrees ? 'ok' : 'bad'} size="sm">
                        {agrees ? <Check /> : <X />} {agrees ? 'Matches on-chain eval' : 'Differs from on-chain eval'}
                      </Badge>
                    </Tooltip>
                  ) : null
                }
              />
              <CardBody>
                <div className="mb-4 flex flex-wrap gap-1.5 font-mono text-[12px]">
                  {bits.map((b, i) => (
                    <span
                      key={i}
                      className={cn(
                        'rounded-md border px-2 py-0.5 transition-colors',
                        b ? 'border-ok-line bg-ok-soft text-ok' : 'border-line bg-surface-sunken text-fg-subtle',
                      )}
                    >
                      {labels[i]} = {b}
                    </span>
                  ))}
                </div>
                {c.circuit ? (
                  <div className="rounded-xl border border-line bg-bg-subtle bg-grid px-2 py-4">
                    <CircuitDiagram
                      circuit={c.circuit}
                      inputs={bits}
                      labels={labels}
                      onToggle={(i) => setWhatIf((cur) => (cur ?? p.info.bits).map((b, j) => (j === i ? 1 - b : b)))}
                    />
                  </div>
                ) : (
                  <Skeleton className="h-56 w-full" />
                )}
                {!whatIf && <p className="mt-3 text-[12.5px] text-fg-subtle">Click any input to explore what would change the outcome.</p>}
              </CardBody>
            </Card>
          </Reveal>

          <Reveal delay={0.04}>
            <Card>
              <CardHeader title="What it does" description={detail} />
              <CardBody className="space-y-4">
                <ActionDetails a={action} />
                <details className="group rounded-lg border border-line">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-[13px] text-fg-muted select-none hover:text-fg">
                    <Code2 className="size-4" /> Raw call
                    <span className="ml-auto text-[12px] group-open:hidden">Show</span>
                  </summary>
                  <div className="space-y-2 border-t border-line p-3 font-mono text-[12px]">
                    <p className="flex items-center gap-2">
                      <span className="text-fg-subtle">to</span> {p.target}
                    </p>
                    <div className="flex items-start gap-2">
                      <span className="text-fg-subtle">data</span>
                      <span className="min-w-0 flex-1 break-all text-fg-muted">{p.data}</span>
                      <CopyButton value={p.data} label="Copy calldata" />
                    </div>
                  </div>
                </details>
              </CardBody>
            </Card>
          </Reveal>
        </div>

        <div className="space-y-6">
          <Reveal delay={0.04}>
            <Card>
              <CardHeader title="Approvals" description={`${approvedCount} of ${c.state.signers.length} signers`} />
              <CardBody className="space-y-2.5">
                {c.state.signers.map((s, i) => {
                  const on = ((p.approvals >> i) & 1) === 1
                  return (
                    <motion.div layout key={s} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <Address value={s} copy={false} />
                        <span className="text-[12px] text-fg-subtle">
                          {signerName(i)}
                          {i === c.role.signerIndex && ' · you'}
                        </span>
                      </span>
                      {on ? (
                        <Badge tone="ok" size="sm">
                          <Check /> Approved
                        </Badge>
                      ) : (
                        <Badge tone="outline" size="sm">
                          Waiting
                        </Badge>
                      )}
                    </motion.div>
                  )
                })}
                {p.vetoed && (
                  <div className="mt-2 flex items-center gap-2 rounded-lg border border-bad-line bg-bad-soft px-3 py-2 text-[13px] text-bad">
                    <Ban className="size-4" /> A guardian vetoed this proposal.
                  </div>
                )}
              </CardBody>
            </Card>
          </Reveal>

          {open && (
            <Reveal delay={0.06}>
              <Card>
                <CardHeader title="Act" description={c.role.address ? undefined : 'Connect a signer or guardian wallet to act.'} />
                <CardBody className="space-y-2.5">
                  {!c.role.address && <WalletButton className="w-full" />}
                  {c.role.isSigner &&
                    (mine ? (
                      <Button variant="secondary" className="w-full" loading={pending === 'Revoke approval'} onClick={() => send('Revoke approval', 'revoke', [BigInt(p.id)])}>
                        <Undo2 /> Revoke my approval
                      </Button>
                    ) : (
                      <Button className="w-full" loading={pending === 'Approve'} onClick={() => send('Approve', 'approve', [BigInt(p.id)], { success: `Approved #${p.id}` })}>
                        <Check /> Approve as {signerName(c.role.signerIndex)}
                      </Button>
                    ))}
                  <Tooltip content={p.info.status === 'ready' ? null : p.info.status === 'waiting' ? `The delay ends in ${formatDuration(p.info.readyIn ?? 0)}.` : `The circuit needs ${p.info.missing ?? 'more'} more approval${p.info.missing === 1 ? '' : 's'}.`}>
                    <span className="block">
                      <Button
                        variant={p.info.status === 'ready' ? 'primary' : 'secondary'}
                        className="w-full"
                        disabled={p.info.status !== 'ready' || !c.role.address}
                        loading={pending === 'Execute'}
                        onClick={() => setConfirm('execute')}
                      >
                        <Play /> Execute
                      </Button>
                    </span>
                  </Tooltip>
                  {c.role.isGuardian && (
                    <Button variant="danger-soft" className="w-full" loading={pending === 'Veto'} onClick={() => setConfirm('veto')}>
                      <Gavel /> Veto as guardian
                    </Button>
                  )}
                </CardBody>
              </Card>
            </Reveal>
          )}

          {action.kind === 'release' &&
            p.info.status === 'executed' &&
            live?.version === action.version &&
            !liveHealth.loading &&
            liveHealth.done < liveHealth.total + (liveHealth.missingManifest ? 1 : 0) && (
            <Reveal delay={0.06}>
              <Card className="p-5">
                <p className="text-[13.5px] font-medium">Release v{action.version} is approved</p>
                <p className="mt-1 text-[13px] text-fg-muted">Upload its files to the DeWEB container so verifiers can read the manifest.</p>
                <Button asChild variant="secondary" className="mt-4 w-full">
                  <Link to={`${c.base}/releases`}>
                    <Upload /> Go to uploads
                  </Link>
                </Button>
              </Card>
            </Reveal>
          )}

          <Reveal delay={0.08}>
            <Card>
              <CardHeader title="Timeline" />
              <CardBody>
                <ol>
                  <Step done icon={<CircleDot />} title="Proposed" time={absoluteTime(p.proposedAt)} />
                  <Step
                    done={c.now >= p.readyAt}
                    active={c.now < p.readyAt && open}
                    icon={<Clock />}
                    title={c.now >= p.readyAt ? 'Delay passed' : 'Delay ends'}
                    time={c.now >= p.readyAt ? absoluteTime(p.readyAt) : `${absoluteTime(p.readyAt)} · in ${formatDuration(p.readyAt - c.now, { compact: true, parts: 3 })}`}
                  />
                  {p.executedAt ? (
                    <Step done icon={<CircleCheck />} title="Executed" time={absoluteTime(p.executedAt)} />
                  ) : p.vetoed ? (
                    <Step done={false} icon={<Ban />} title="Vetoed" time="Can never execute" />
                  ) : (
                    <Step done={false} icon={<Play />} title="Execution window closes" time={absoluteTime(p.readyAt + EXECUTION_WINDOW)} />
                  )}
                </ol>
              </CardBody>
            </Card>
          </Reveal>
        </div>
      </div>

      <Confirm
        open={confirm === 'execute'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Execute #${p.id}?`}
        body={`The gate will ask the policy circuit once more, then ${title.toLowerCase()}. This cannot be undone.`}
        confirm="Execute"
        onConfirm={() => send('Execute', 'execute', [BigInt(p.id)], { success: `Executed #${p.id}` })}
      />
      <Confirm
        open={confirm === 'veto'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Veto #${p.id}?`}
        tone="danger"
        body="A veto is permanent: the circuit will never approve this proposal, even if every signer approves it. Signers can propose again."
        confirm="Veto proposal"
        onConfirm={() => send('Veto', 'veto', [BigInt(p.id)], { success: `Vetoed #${p.id}` })}
      />
    </div>
  )
}
