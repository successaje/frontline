import type { ResolvedRelease } from '@core/verify.mjs'
import {
  ArrowRight,
  ArrowUpRight,
  Blocks,
  FileCheck2,
  FileCode2,
  Globe,
  Network,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Terminal,
  type LucideIcon,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Address, CopyButton, Hash } from '@/components/ui/identity'
import { EASE_OUT, Reveal } from '@/components/ui/motion'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card, CardBody, CardHeader, Container, Eyebrow, Kbd } from '@/components/ui/primitives'
import { EXPLORER, IS_FORK, PINS, gateway, resolveQuery, type Pin } from '@/config/network'
import { SignalField } from '@/features/landing/signal-field'
import { DrpcMark, OkxMark, TapeOutMark } from '@/components/brand/ecosystem'
import { StepsList } from '@/features/verify/steps-list'
import { STATUS_COPY, useVerification } from '@/features/verify/use-verification'
import { absoluteTime, formatBytes, formatDuration, plural, relativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const CHECKS: { icon: LucideIcon; title: string; body: string; marks?: ReactNode }[] = [
  {
    icon: Network,
    title: 'Two operators agree',
    body: 'Every read comes from two independent RPC operators at the same block.',
    marks: (
      <span className="flex items-center gap-1.5" aria-label="OKX and dRPC">
        <OkxMark className="size-3.5 text-fg" />
        <DrpcMark className="h-4 w-auto" />
      </span>
    ),
  },
  {
    icon: Blocks,
    title: 'The circuit approved it',
    body: 'Only a release the TapeOut circuit approved can be live.',
    marks: <TapeOutMark className="h-3.5 w-auto text-fg" title="TapeOut" />,
  },
  {
    icon: FileCheck2,
    title: 'Every byte matches',
    body: 'Each file the site serves is hashed against the approved manifest.',
  },
  {
    icon: ShieldCheck,
    title: 'The rule is sound',
    body: 'The release rule is checked on every possible input.',
  },
]

function SearchBox({ initial = '', autoFocus }: { initial?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState(initial)
  const navigate = useNavigate()
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) navigate(`/check/${encodeURIComponent(q.trim())}`)
  }
  return (
    <form onSubmit={submit} role="search" className="group relative">
      <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-fg-subtle transition-colors group-focus-within:text-brand" />
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus={autoFocus}
        spellCheck={false}
        autoCapitalize="off"
        aria-label="Site address or on-chain name"
        placeholder="app.example.xyz or 1.2.455.tape"
        className="h-14 w-full rounded-2xl border border-line bg-surface/85 pr-32 pl-12 font-mono text-[15px] shadow-[0_10px_40px_-18px_rgba(0,0,0,0.45)] backdrop-blur-md transition-[border-color,box-shadow] outline-none hover:border-line-strong focus:border-brand focus:ring-4 focus:ring-ring"
      />
      <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-2">
        <Kbd className="hidden sm:inline-flex">/</Kbd>
        <Button type="submit" size="sm" className="rounded-xl">
          Check
        </Button>
      </div>
    </form>
  )
}

function PinnedChips() {
  if (!PINS.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
      <span>Protected sites:</span>
      {PINS.map((p) => (
        <Link
          key={p.origin}
          to={`/check/${encodeURIComponent(new URL(p.origin).host)}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[12px] transition-colors hover:border-line-strong hover:text-fg"
        >
          <ShieldCheck className="size-3.5 text-ok" />
          {new URL(p.origin).host}
        </Link>
      ))}
    </div>
  )
}

function Verdict({ info, pin }: { info: ResolvedRelease; pin: Pin | null }) {
  const files = Object.values(info.manifest.files)
  const size = files.reduce((a, f) => a + f.size, 0)
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE_OUT }}
    >
      <Card className="relative overflow-hidden border-ok-line">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(70%_120%_at_0%_0%,var(--ok-soft),transparent_60%)]"
        />
        <div className="relative flex flex-col gap-6 p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <motion.span
              initial={{ scale: 0.5, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.1 }}
              className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-ok text-white shadow-md"
            >
              <ShieldCheck className="size-6" />
            </motion.span>
            <div>
              <p className="text-[13px] font-medium text-ok">Protected by Frontline</p>
              <h2 className="mt-0.5 text-2xl font-semibold tracking-tight">
                {pin?.label ?? info.manifest.name}
              </h2>
              <p className="mt-1 text-[14px] text-fg-muted">
                Release <span className="font-medium text-fg">v{info.release.version}</span>, approved by its
                circuit{' '}
                <Tooltip content={absoluteTime(info.release.approvedAt)}>
                  <span className="underline decoration-line-strong decoration-dotted underline-offset-4">
                    {relativeTime(info.release.approvedAt, info.block.timestamp)}
                  </span>
                </Tooltip>
                . {plural(files.length, 'file')}, {formatBytes(size)}.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:pl-16">
            <Button asChild variant="secondary">
              <a href={gateway(info.name)} target="_blank" rel="noreferrer">
                Verified copy on DeWEB <ArrowUpRight />
              </a>
            </Button>
            <Button asChild>
              <Link to={`/console/${info.name}`}>
                Open in console <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </Card>
    </motion.div>
  )
}

function Failure({ code, message, onRetry }: { code?: string; message: string; onRetry: () => void }) {
  const copy = (code && STATUS_COPY[code]) || { title: 'Verification failed', body: message }
  const transient = code === 'rpc-unavailable' || code === 'chain-disagreement'
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-bad-line">
        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-7">
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-bad-soft text-bad">
              <ShieldAlert className="size-6" />
            </span>
            <div>
              <p className="text-[13px] font-medium text-bad">Signing would be blocked</p>
              <h2 className="mt-0.5 text-xl font-semibold tracking-tight">{copy.title}</h2>
              <p className="mt-1 max-w-xl text-[14px] text-fg-muted">{copy.body}</p>
              {code && <p className="mt-2 font-mono text-[12px] text-fg-subtle">{message}</p>}
            </div>
          </div>
          {transient && (
            <Button variant="secondary" onClick={onRetry}>
              <RotateCcw /> Try again
            </Button>
          )}
        </div>
      </Card>
    </motion.div>
  )
}

function Unprotected({ message }: { message: string }) {
  return (
    <Reveal>
      <Card>
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-xl border border-line bg-surface-sunken text-fg-muted">
            <ShieldQuestion className="size-6" />
          </span>
          <h2 className="mt-4 text-xl font-semibold">{message}</h2>
          <p className="mt-2 max-w-md text-[14px] text-fg-muted">
            Frontline checks sites that are pinned to an on-chain name. An unpinned site can still be
            legitimate, but nothing stops whoever controls its domain from changing what you sign.
          </p>
          <div className="mt-6 flex gap-2">
            <Button asChild variant="secondary">
              <Link to="/designer">Are you the team? Design your rule</Link>
            </Button>
          </div>
        </div>
      </Card>
    </Reveal>
  )
}

function ReleaseCard({ info }: { info: ResolvedRelease }) {
  const entries = Object.entries(info.manifest.files).sort(([a], [b]) =>
    a === '/index.html' ? -1 : b === '/index.html' ? 1 : a.localeCompare(b),
  )
  return (
    <Reveal>
      <Card>
        <CardHeader
          title="Approved release"
          description={`What ${info.manifest.origins.join(', ') || 'the domain'} must serve, byte for byte.`}
          action={
            <Badge tone="ok" size="sm">
              v{info.release.version}
            </Badge>
          }
        />
        <CardBody className="space-y-4">
          <dl className="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-[auto_1fr]">
            <dt className="text-fg-muted">Manifest</dt>
            <dd>
              <Hash value={info.release.manifestSha256} />
            </dd>
            <dt className="text-fg-muted">Upload root</dt>
            <dd>
              <Hash value={info.release.uploadRoot} />
            </dd>
            <dt className="text-fg-muted">Approved</dt>
            <dd className="tabular">
              {absoluteTime(info.release.approvedAt)} · proposal #{info.release.proposalId}
            </dd>
            <dt className="text-fg-muted">Inline scripts</dt>
            <dd>{info.manifest.inlineScripts.length} approved by hash</dd>
          </dl>
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-[12.5px]">
              <caption className="sr-only">Files in the approved release</caption>
              <thead className="bg-surface-sunken text-left text-fg-subtle">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    File
                  </th>
                  <th scope="col" className="hidden px-3 py-2 font-medium sm:table-cell">
                    SHA-256
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Size
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map(([path, f]) => (
                  <tr key={path} className="transition-colors hover:bg-bg-subtle">
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2 font-mono">
                        <FileCode2 className="size-3.5 shrink-0 text-fg-subtle" />
                        <span className="truncate">{path}</span>
                      </span>
                    </td>
                    <td className="hidden px-3 py-2 sm:table-cell">
                      <Hash value={f.sha256} />
                    </td>
                    <td className="tabular px-3 py-2 text-right font-mono text-fg-muted">
                      {formatBytes(f.size)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </Reveal>
  )
}

function RuleCard({ info }: { info: ResolvedRelease }) {
  return (
    <Reveal delay={0.05}>
      <Card>
        <CardHeader
          title="Release rule"
          description="Checked on every input of the on-chain circuit."
          action={
            <Button asChild variant="ghost" size="xs">
              <Link to={`/console/${info.name}/policy`}>
                Circuit <ArrowRight />
              </Link>
            </Button>
          }
        />
        <CardBody>
          <ul className="space-y-2.5">
            {info.policy.summary.slice(1).map((l) => (
              <li
                key={l}
                className={cn('flex gap-2.5 text-[14px] leading-snug', l.startsWith('WARNING') && 'text-bad')}
              >
                <ShieldCheck
                  className={cn('mt-0.5 size-4 shrink-0', l.startsWith('WARNING') ? 'text-bad' : 'text-ok')}
                />
                {l.replace(/^WARNING: /, '')}
              </li>
            ))}
          </ul>
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 border-t border-line pt-4 text-[13px]">
            <dt className="text-fg-muted">Delay</dt>
            <dd>{formatDuration(info.delay)}</dd>
            <dt className="self-start pt-0.5 text-fg-muted">Signers</dt>
            <dd className="space-y-1">
              {info.signers.map((s) => (
                <div key={s}>
                  <Address value={s} explorer={EXPLORER} />
                </div>
              ))}
            </dd>
            <dt className="text-fg-muted">Gate</dt>
            <dd>
              <Address value={info.gate} explorer={EXPLORER} />
            </dd>
            <dt className="text-fg-muted">Container</dt>
            <dd>
              <Address value={info.container} explorer={EXPLORER} />
            </dd>
          </dl>
        </CardBody>
      </Card>
    </Reveal>
  )
}

function LiveCard({ info, pin }: { info: ResolvedRelease; pin: Pin | null }) {
  const cli = `frontline verify --name ${info.name}${pin ? ` --url ${pin.origin}` : ''}`
  return (
    <Reveal delay={0.08}>
      <Card>
        <CardHeader
          title="Check the live domain"
          description="A page can only be compared from outside itself: in the wallet, the browser extension or the CLI."
        />
        <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-surface-sunken py-1 pr-1 pl-3">
            <Terminal className="size-4 shrink-0 text-fg-subtle" />
            <code className="min-w-0 flex-1 truncate text-[12px]">{cli}</code>
            <CopyButton value={cli} label="Copy command" />
          </div>
          <Button asChild variant="secondary" className="shrink-0">
            <Link to="/docs#extension">
              <Globe /> Get the extension
            </Link>
          </Button>
        </CardBody>
      </Card>
    </Reveal>
  )
}

export default function CheckPage() {
  const { query } = useParams()
  const q = query ? decodeURIComponent(query) : ''
  const resolved = useMemo(() => (q ? resolveQuery(q) : null), [q])
  const name = resolved && 'name' in resolved ? resolved.name : null
  const pin = resolved && 'name' in resolved ? resolved.pin : null
  const v = useVerification(name)

  return (
    <>
      <title>{q ? `${q} · Check a site · Frontline` : 'Check a site · Frontline'}</title>
      <div className="relative isolate overflow-hidden border-b border-line">
        {q ? (
          <div aria-hidden className="bg-grid mask-fade-b absolute inset-0 -z-10 opacity-60" />
        ) : (
          <>
            <SignalField
              className="absolute inset-0 -z-20 opacity-80"
              hub={{ x: 0.5, y: 0.5 }}
              ring={250}
              density={0.55}
              seed={11}
            />
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-[radial-gradient(48%_55%_at_50%_50%,var(--bg)_40%,transparent)]"
            />
          </>
        )}
        <Container className={cn('transition-[padding] duration-500', q ? 'py-10' : 'py-24 sm:py-32')}>
          <div className="mx-auto max-w-2xl">
            <AnimatePresence initial={false}>
              {!q && (
                <motion.div exit={{ opacity: 0, height: 0 }} className="mb-8 text-center">
                  <Eyebrow>Check a site</Eyebrow>
                  <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">
                    Is this frontend the real one?
                  </h1>
                  <p className="mt-4 text-[16px] text-fg-muted">
                    See the release a protocol’s circuit approved on X Layer, who can change it, and the exact
                    rule they must follow.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
            <SearchBox key={q} initial={q} autoFocus={!q} />
            <div className="mt-4">{!q && <PinnedChips />}</div>
            {IS_FORK && !q && (
              <p className="mt-6 text-center text-[12.5px] text-fg-subtle">
                Reading a local fork of X Layer mainnet.
              </p>
            )}
          </div>
          {!q && (
            <ul className="mx-auto mt-14 grid max-w-4xl gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {CHECKS.map(({ icon: Icon, title, body, marks }) => (
                <li key={title} className="bg-bg/90 p-5 backdrop-blur">
                  <span className="flex items-center justify-between gap-2">
                    <Icon className="size-4 text-brand" />
                    {marks && <span className="opacity-80">{marks}</span>}
                  </span>
                  <p className="mt-3 text-[13.5px] font-semibold">{title}</p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-fg-muted">{body}</p>
                </li>
              ))}
            </ul>
          )}
          <div></div>
        </Container>
      </div>

      {q && (
        <Container className="space-y-6 py-10">
          {resolved && 'error' in resolved ? (
            <Unprotected message={resolved.error} />
          ) : (
            <>
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div className="min-w-0 space-y-6">
                  {v.isSuccess ? (
                    <Verdict info={v.data} pin={pin} />
                  ) : v.isError ? (
                    <Failure code={v.error.code} message={v.error.message} onRetry={() => void v.refetch()} />
                  ) : (
                    <Card className="flex min-h-40 items-center gap-4 p-7" aria-busy>
                      <span className="skeleton size-12 rounded-xl" />
                      <div className="flex-1 space-y-2.5">
                        <span className="skeleton block h-3.5 w-40 rounded" />
                        <span className="skeleton block h-6 w-64 rounded" />
                        <span className="skeleton block h-3.5 w-80 max-w-full rounded" />
                      </div>
                    </Card>
                  )}
                  {v.isSuccess && <ReleaseCard info={v.data} />}
                  {v.isSuccess && <LiveCard info={v.data} pin={pin} />}
                </div>
                <div className="space-y-6">
                  <Card className="p-5">
                    <p className="mb-4 text-[12px] font-medium text-fg-subtle">
                      Verifying <span className="font-mono text-fg">{name}</span>
                    </p>
                    <StepsList steps={v.steps} />
                  </Card>
                  {v.isSuccess && <RuleCard info={v.data} />}
                </div>
              </div>
            </>
          )}
        </Container>
      )}
    </>
  )
}
