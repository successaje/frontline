import { parseName } from '@core/config.mjs'
import { ArrowRight, BookOpen, FlaskConical, Search, Workflow } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { LogoMark } from '@/components/brand/logo'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { RevealGroup, RevealItem } from '@/components/ui/motion'
import { Badge, Card, Container, Input, Skeleton } from '@/components/ui/primitives'
import { DEPLOYMENT, IS_FORK, NETWORK, PINS } from '@/config/network'
import { useGateIdentity, useGateState } from '@/features/gate/hooks'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'

/** A gate at a glance, read live from chain. */
function GateCard({
  name,
  label,
  origin,
  demo,
}: {
  name: string
  label: string
  origin?: string
  demo?: boolean
}) {
  const id = useGateIdentity(name)
  const st = useGateState(id.data?.gate)
  const s = st.data
  const stats: [string, string | undefined][] = [
    ['Releases', s && String(s.releaseCount)],
    ['Proposals', s && String(s.proposalCount)],
    ['Signers', s && String(s.signers.length)],
    ['Delay', s && formatDuration(s.delay, { compact: true })],
  ]
  return (
    <Link
      to={`/console/${name}`}
      className="group relative block overflow-hidden rounded-2xl border border-line bg-surface shadow-xs transition-[border-color,box-shadow,transform] duration-200 outline-none hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lg focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(60%_100%_at_0%_0%,var(--brand-soft),transparent)] opacity-70"
      />
      <div className="relative flex items-center gap-3.5 p-4 pb-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-sunken shadow-xs">
          <LogoMark className="size-6" title="" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold">{label}</span>
            {demo && (
              <Badge tone="warn" size="sm">
                <FlaskConical /> fork
              </Badge>
            )}
          </span>
          <span className="block truncate font-mono text-[12.5px] text-fg-muted">
            {name}
            {origin && ` · ${new URL(origin).host}`}
          </span>
        </span>
        {s ? (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium',
              s.live ? 'bg-ok-soft text-ok' : 'bg-bg-subtle text-fg-muted',
            )}
          >
            <span className={cn('size-1.5 rounded-full', s.live ? 'bg-ok' : 'bg-fg-subtle')} />
            {s.live ? 'Live' : 'Inactive'}
          </span>
        ) : id.isError ? (
          <span className="text-[11.5px] text-bad">Unavailable</span>
        ) : (
          <Skeleton className="h-5 w-14 rounded-full" />
        )}
        <ArrowRight className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5" />
      </div>
      <dl className="relative grid grid-cols-4 border-t border-line">
        {stats.map(([l, v]) => (
          <div key={l} className="border-r border-line px-4 py-2.5 last:border-r-0">
            <dt className="text-[11px] text-fg-subtle">{l}</dt>
            <dd className="tabular mt-0.5 font-mono text-[14px] font-medium">
              {v ?? <Skeleton className="mt-1 h-4 w-8" />}
            </dd>
          </div>
        ))}
      </dl>
    </Link>
  )
}

export default function ConsoleIndex() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const known = useMemo(() => {
    const m = new Map<string, { name: string; label: string; origin?: string; demo?: boolean }>()
    if (DEPLOYMENT) m.set(DEPLOYMENT.name, { name: DEPLOYMENT.name, label: 'Your deployment', demo: IS_FORK })
    for (const p of PINS)
      m.set(p.name, { name: p.name, label: p.label ?? p.origin, origin: p.origin, demo: IS_FORK })
    return [...m.values()]
  }, [])

  const open = (e: FormEvent) => {
    e.preventDefault()
    const n = parseName(q, NETWORK)
    if (!n) return setError('Enter an X Layer on-chain name, like 1.2.455.tape')
    navigate(`/console/${n.canonical}`)
  }

  return (
    <>
      <title>Console · Frontline</title>
      <PageHeader
        eyebrow="Console"
        title="Run releases through your circuit"
        description="Propose a release, collect approvals, watch the delay, execute and upload to DeWEB. Every step is a transaction your policy circuit decides on."
      />
      <Container className="grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <form onSubmit={open} className="flex gap-2" role="search">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setError(null)
                }}
                aria-invalid={!!error || undefined}
                aria-describedby={error ? 'name-error' : undefined}
                placeholder="Open a gate by on-chain name, e.g. 1.2.455.tape"
                className="h-11 pl-9 font-mono"
              />
            </div>
            <Button type="submit" size="lg" className="h-11">
              Open
            </Button>
          </form>
          {error && (
            <p id="name-error" className="-mt-4 text-[13px] text-bad" role="alert">
              {error}
            </p>
          )}

          <div>
            <h2 className="mb-3 text-[13px] font-medium text-fg-muted">Gates</h2>
            {known.length ? (
              <RevealGroup className={cn('grid gap-3', known.length > 1 && 'xl:grid-cols-2')}>
                {known.map((g) => (
                  <RevealItem key={g.name}>
                    <GateCard {...g} />
                  </RevealItem>
                ))}
              </RevealGroup>
            ) : (
              <Card className="p-8 text-center text-[14px] text-fg-muted">
                No gates are pinned on this network yet. Open one by name, or set one up with the deploy
                script.
              </Card>
            )}
          </div>
        </div>

        <aside className="space-y-3">
          <h2 className="text-[13px] font-medium text-fg-muted">New to Frontline?</h2>
          {[
            {
              to: '/designer',
              icon: Workflow,
              title: 'Design your rule',
              body: 'Pick signers, threshold and delay, then export the circuit.',
            },
            {
              to: '/docs#setup',
              icon: BookOpen,
              title: 'Set up a gate',
              body: 'Tape out the circuit, open its container and hand it to a gate.',
            },
          ].map((c) => (
            <Link
              key={c.to}
              to={c.to}
              className="group flex gap-3 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
            >
              <c.icon className="mt-0.5 size-4 shrink-0 text-brand" />
              <span>
                <span className="block text-[14px] font-medium">{c.title}</span>
                <span className="block text-[13px] text-fg-muted">{c.body}</span>
              </span>
            </Link>
          ))}
        </aside>
      </Container>
    </>
  )
}
