import { parseName } from '@core/config.mjs'
import { ArrowRight, BookOpen, FlaskConical, Search, Workflow } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { LogoMark } from '@/components/brand/logo'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { RevealGroup, RevealItem } from '@/components/ui/motion'
import { Badge, Card, Container, Input } from '@/components/ui/primitives'
import { DEPLOYMENT, IS_FORK, NETWORK, PINS } from '@/config/network'

export default function ConsoleIndex() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const known = useMemo(() => {
    const m = new Map<string, { name: string; label: string; origin?: string; demo?: boolean }>()
    if (DEPLOYMENT) m.set(DEPLOYMENT.name, { name: DEPLOYMENT.name, label: 'Your deployment', demo: IS_FORK })
    for (const p of PINS) m.set(p.name, { name: p.name, label: p.label ?? p.origin, origin: p.origin, demo: IS_FORK })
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
              <RevealGroup className="grid gap-3 sm:grid-cols-2">
                {known.map((g) => (
                  <RevealItem key={g.name}>
                    <Link
                      to={`/console/${g.name}`}
                      className="group flex items-center gap-4 rounded-xl border border-line bg-surface p-4 shadow-xs transition-[border-color,box-shadow,transform] duration-200 outline-none hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-sunken">
                        <LogoMark className="size-6" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-semibold">{g.label}</span>
                          {g.demo && (
                            <Badge tone="warn" size="sm">
                              <FlaskConical /> fork
                            </Badge>
                          )}
                        </span>
                        <span className="block truncate font-mono text-[12.5px] text-fg-muted">
                          {g.name}
                          {g.origin && ` · ${new URL(g.origin).host}`}
                        </span>
                      </span>
                      <ArrowRight className="size-4 text-fg-subtle transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </RevealItem>
                ))}
              </RevealGroup>
            ) : (
              <Card className="p-8 text-center text-[14px] text-fg-muted">
                No gates are pinned on this network yet. Open one by name, or set one up with the deploy script.
              </Card>
            )}
          </div>
        </div>

        <aside className="space-y-3">
          <h2 className="text-[13px] font-medium text-fg-muted">New to Frontline?</h2>
          {[
            { to: '/designer', icon: Workflow, title: 'Design your rule', body: 'Pick signers, threshold and delay, then export the circuit.' },
            { to: '/docs#setup', icon: BookOpen, title: 'Set up a gate', body: 'Tape out the circuit, open its container and hand it to a gate.' },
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
