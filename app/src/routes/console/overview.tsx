import { ArrowRight, Clock, FileStack, Inbox, ListChecks, ShieldCheck, Users } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Address } from '@/components/ui/identity'
import { Reveal } from '@/components/ui/motion'
import { Badge, Card, CardBody, CardHeader, EmptyState, Skeleton } from '@/components/ui/primitives'
import { EXPLORER } from '@/config/network'
import { ProposalRow, Stat, signerName } from '@/features/gate/components'
import { useReleases } from '@/features/gate/hooks'
import { ReleaseHealth, useReleaseHealth } from '@/features/gate/release-health'
import { formatDuration, relativeTime } from '@/lib/format'
import { isOpen } from '@/lib/proposals'
import { useConsole } from './layout'

export default function Overview() {
  const c = useConsole()
  const releases = useReleases(c.gate, c.state)
  const current = releases.data?.find((r) => r.current)
  const health = useReleaseHealth(c.state.container, current?.version, current?.manifestSha256)
  const open = c.proposals?.filter((p) => isOpen(p.info.status)) ?? []
  const attention = open.filter(
    (p) =>
      p.info.status === 'ready' ||
      (c.role.isSigner && !((p.approvals >> c.role.signerIndex) & 1)) ||
      c.role.isGuardian,
  )
  const rule = c.report?.cases.delayElapsed.minSigners
  const nextReady = open.filter((p) => p.info.status === 'waiting').sort((a, b) => (a.info.readyIn ?? 0) - (b.info.readyIn ?? 0))[0]

  return (
    <div className="space-y-6">
      <Reveal className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={<FileStack />}
          label="Current release"
          value={current ? `v${current.version}` : releases.isLoading ? <Skeleton className="h-7 w-12" /> : 'None'}
          hint={current ? `approved ${relativeTime(current.approvedAt, c.now)}` : 'Propose the first release'}
        />
        <Stat
          icon={<ListChecks />}
          label="Open proposals"
          value={c.proposals ? open.length : <Skeleton className="h-7 w-8" />}
          hint={nextReady ? `next ready in ${formatDuration(nextReady.info.readyIn ?? 0, { compact: true })}` : open.some((p) => p.info.status === 'ready') ? 'one is ready to execute' : 'nothing waiting'}
        />
        <Stat
          icon={<Users />}
          label="Release rule"
          value={rule ? `${rule} of ${c.state.signers.length}` : '—'}
          hint={`after ${formatDuration(c.state.delay)}, guardian can veto`}
        />
        <Stat
          icon={<ShieldCheck />}
          label="DeWEB container"
          value={c.state.live ? 'Active' : 'Inactive'}
          hint={current ? `${health.done}/${health.total || '…'} files uploaded` : 'no release yet'}
        />
      </Reveal>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {(c.role.isSigner || c.role.isGuardian) && (
            <Reveal>
              <Card className="overflow-hidden">
                <CardHeader title="Needs your attention" description={c.role.isGuardian ? 'Review proposals during their delay; veto anything you don’t recognise.' : 'Proposals waiting for your approval, or ready to execute.'} />
                {attention.length ? (
                  <ul className="mt-4 divide-y divide-line border-t border-line">
                    <AnimatePresence initial={false}>
                      {attention.map((p) => (
                        <ProposalRow key={p.id} p={p} gate={c.gate} signers={c.state.signers} href={`${c.base}/proposals/${p.id}`} />
                      ))}
                    </AnimatePresence>
                  </ul>
                ) : (
                  <EmptyState className="py-10" icon={<Inbox />} title="All caught up" description="Nothing needs you right now." />
                )}
              </Card>
            </Reveal>
          )}

          <Reveal delay={0.04}>
            <Card className="overflow-hidden">
              <CardHeader
                title="Recent proposals"
                action={
                  <Button asChild variant="ghost" size="xs">
                    <Link to={`${c.base}/proposals`}>
                      All <ArrowRight />
                    </Link>
                  </Button>
                }
              />
              {!c.proposals ? (
                <div className="space-y-2 p-5">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : c.proposals.length ? (
                <ul className="mt-4 divide-y divide-line border-t border-line">
                  {c.proposals.slice(0, 6).map((p) => (
                    <ProposalRow key={p.id} p={p} gate={c.gate} signers={c.state.signers} href={`${c.base}/proposals/${p.id}`} />
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={<ListChecks />}
                  title="No proposals yet"
                  description="Every change to this gate starts as a proposal."
                  action={
                    <Button asChild>
                      <Link to={`${c.base}/releases/new`}>Propose a release</Link>
                    </Button>
                  }
                />
              )}
            </Card>
          </Reveal>
        </div>

        <div className="space-y-6">
          <Reveal delay={0.06}>
            <Card>
              <CardHeader
                title="Live release"
                action={current && <Badge tone="ok" size="sm">v{current.version}</Badge>}
                description={current ? `Proposal #${current.proposalId}, ${relativeTime(current.approvedAt, c.now)}` : 'No release approved yet.'}
              />
              <CardBody>{current ? <ReleaseHealth health={health} /> : <p className="text-[13px] text-fg-muted">Approved releases appear here.</p>}</CardBody>
            </Card>
          </Reveal>
          <Reveal delay={0.08}>
            <Card>
              <CardHeader title="People" description="Who the circuit listens to." />
              <CardBody className="space-y-4">
                <div className="space-y-2">
                  <p className="text-[12px] font-medium text-fg-subtle">Signers</p>
                  {c.state.signers.map((s, i) => (
                    <div key={s} className="flex items-center justify-between gap-2">
                      <Address value={s} explorer={EXPLORER} />
                      <span className="text-[12px] text-fg-muted">
                        {signerName(i)}
                        {i === c.role.signerIndex && ' · you'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-2 border-t border-line pt-4">
                  <p className="flex items-center gap-1.5 text-[12px] font-medium text-fg-subtle">Guardians</p>
                  {c.state.guardians.length ? (
                    c.state.guardians.map((g) => <Address key={g} value={g} explorer={EXPLORER} />)
                  ) : (
                    <p className="text-[13px] text-fg-muted">None. Consider adding one: only a guardian can stop a release during its delay.</p>
                  )}
                </div>
                <p className="flex items-center gap-1.5 border-t border-line pt-4 text-[12.5px] text-fg-muted">
                  <Clock className="size-3.5" /> Delay {formatDuration(c.state.delay)} · execution window 14 days
                </p>
              </CardBody>
            </Card>
          </Reveal>
        </div>
      </div>
    </div>
  )
}
