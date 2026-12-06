import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  FileCode2,
  FileMinus2,
  FilePen,
  FilePlus2,
  PartyPopper,
  RotateCcw,
  Send,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { WalletButton } from '@/components/layout/wallet'
import { Button } from '@/components/ui/button'
import { Hash } from '@/components/ui/identity'
import { EASE_OUT } from '@/components/ui/motion'
import { Badge, Card, CardBody, CardHeader, Field, Input } from '@/components/ui/primitives'
import { PINS } from '@/config/network'
import { encodeGateCall, useGateWrite, useManifest, useReleases } from '@/features/gate/hooks'
import {
  diffManifests,
  externalRefs,
  makeBundle,
  saveBundle,
  type Bundle,
  type PickedFile,
} from '@/features/release/bundle'
import { FolderDrop } from '@/features/release/dropzone'
import { formatBytes, formatDuration, plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useConsole } from './layout'

const STEPS = ['Build', 'Review', 'Propose'] as const

function Stepper({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === step ? 'step' : undefined}>
          <span
            className={cn(
              'flex size-6 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors duration-300',
              i < step
                ? 'border-ok bg-ok text-white'
                : i === step
                  ? 'border-brand bg-brand text-brand-fg'
                  : 'border-line bg-surface text-fg-subtle',
            )}
          >
            {i < step ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
          </span>
          <span className={cn('text-[13px] font-medium', i === step ? 'text-fg' : 'text-fg-muted')}>{s}</span>
          {i < STEPS.length - 1 && (
            <span className="relative mx-1 h-px w-10 overflow-hidden bg-line sm:w-16">
              <motion.span
                className="absolute inset-0 origin-left bg-ok"
                initial={false}
                animate={{ scaleX: i < step ? 1 : 0 }}
                transition={{ duration: 0.4, ease: EASE_OUT }}
              />
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

const slide = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.35, ease: EASE_OUT } },
  exit: { opacity: 0, x: -16, transition: { duration: 0.2 } },
}

export default function NewRelease() {
  const c = useConsole()
  const releases = useReleases(c.gate, c.state)
  const current = releases.data?.find((r) => r.current)
  const currentManifest = useManifest(c.state.container, current?.version)
  const pin = PINS.find((p) => p.name === c.identity.name)
  const { send, pending } = useGateWrite(c.gate)

  const [files, setFiles] = useState<PickedFile[] | null>(null)
  const [built, setBuilt] = useState<{ key: string; bundle: Bundle } | null>(null)
  const [proposedId, setProposedId] = useState<number | null>(null)

  // editable fields default to the live release's values until someone edits them
  const latest = releases.data?.reduce((m, r) => Math.max(m, r.version), 0) ?? 0
  const [versionEdit, setVersion] = useState<number | null>(null)
  const [nameEdit, setName] = useState<string | null>(null)
  const [originsEdit, setOrigins] = useState<string | null>(null)
  const version = versionEdit ?? latest + 1
  const name = nameEdit ?? currentManifest.data?.name ?? c.label
  const origins = originsEdit ?? currentManifest.data?.origins.join(', ') ?? pin?.origin ?? ''

  // rebuild whenever the inputs that shape the manifest change
  const originList = origins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  const key = files ? `${files.length}:${name}:${version}:${originList.join()}` : ''
  useEffect(() => {
    if (!files) return
    let live = true
    makeBundle(files, { name, version, origins: originList })
      .then((b) => live && setBuilt({ key, bundle: b }))
      .catch((e) => {
        if (!live) return
        toast.error('Could not build a release from this folder', { description: (e as Error).message })
        setFiles(null)
      })
    return () => {
      live = false
    }
    // originList is derived from `origins`, already covered by `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, key])
  const bundle = files && built?.key === key ? built.bundle : files ? (built?.bundle ?? null) : null
  const busy = !!files && built?.key !== key
  const step = proposedId !== null ? 3 : bundle && files ? 1 : 0
  const diff = useMemo(
    () => (bundle ? diffManifests(currentManifest.data, bundle.manifest) : null),
    [bundle, currentManifest.data],
  )
  const external = useMemo(() => (bundle ? externalRefs(bundle.files) : []), [bundle])
  const versionError = version <= latest ? `Must be above v${latest}, the latest approved release.` : null
  const originError = origins.split(',').some((o) => o.trim() && !/^https?:\/\/[^/\s]+$/.test(o.trim()))
    ? 'Use full origins like https://app.example.xyz, separated by commas.'
    : null

  const propose = async () => {
    if (!bundle) return
    await saveBundle(bundle)
    const r = await send(
      `Propose release v${bundle.version}`,
      'propose',
      [
        c.gate,
        0n,
        encodeGateCall('release', [BigInt(bundle.version), bundle.manifestSha256, bundle.uploadRoot]),
      ],
      {
        success: `Release v${bundle.version} proposed`,
      },
    )
    if (r) {
      setProposedId(c.state.proposalCount)
      // the confirmation is much shorter than the review it replaces: bring it into view
      window.scrollTo({
        top: 0,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <title>{`New release · ${c.label} · Frontline`}</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to={`${c.base}/releases`}
          className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg"
        >
          <ArrowLeft className="size-3.5" /> Releases
        </Link>
        <Stepper step={Math.min(step, 2)} />
      </div>

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div key="build" {...slide}>
            <Card>
              <CardHeader
                title="Select the build"
                description="Frontline hashes every file in your browser. Nothing is uploaded until the circuit approves the release."
              />
              <CardBody>
                <FolderDrop busy={busy} onFiles={setFiles} />
              </CardBody>
            </Card>
          </motion.div>
        )}

        {step === 1 && bundle && diff && (
          <motion.div key="review" {...slide} className="space-y-6">
            <Card>
              <CardHeader
                title="Release details"
                description="These go into the manifest, so they are part of what signers approve."
              />
              <CardBody className="grid gap-4 sm:grid-cols-[120px_1fr_1.4fr]">
                <Field label="Version" htmlFor="v" error={versionError}>
                  <Input
                    id="v"
                    type="number"
                    min={latest + 1}
                    value={version}
                    onChange={(e) => setVersion(Number(e.target.value) || 0)}
                    className="font-mono"
                    aria-invalid={!!versionError || undefined}
                  />
                </Field>
                <Field label="Name" htmlFor="n">
                  <Input id="n" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field
                  label="Origins"
                  htmlFor="o"
                  hint="Where this build is served. Verifiers compare these origins only."
                  error={originError}
                >
                  <Input
                    id="o"
                    value={origins}
                    onChange={(e) => setOrigins(e.target.value)}
                    className="font-mono"
                    placeholder="https://app.example.xyz"
                    aria-invalid={!!originError || undefined}
                  />
                </Field>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="What changes"
                description={
                  current
                    ? `Compared with the live release, v${current.version}.`
                    : 'The first release of this gate.'
                }
                action={
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      setFiles(null)
                      setBuilt(null)
                    }}
                  >
                    <RotateCcw /> Other folder
                  </Button>
                }
              />
              <CardBody className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={diff.changed.length ? 'warn' : 'neutral'}>
                    <FilePen /> {diff.changed.length} changed
                  </Badge>
                  <Badge tone={diff.added.length ? 'brand' : 'neutral'}>
                    <FilePlus2 /> {diff.added.length} added
                  </Badge>
                  <Badge tone={diff.removed.length ? 'bad' : 'neutral'}>
                    <FileMinus2 /> {diff.removed.length} removed
                  </Badge>
                  <Badge tone="outline">{diff.unchanged} unchanged</Badge>
                </div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Files in this release"
                  className="max-h-80 overflow-auto rounded-lg border border-line outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
                >
                  <table className="w-full text-[12.5px]">
                    <caption className="sr-only">Files in this release</caption>
                    <thead className="sticky top-0 bg-surface-sunken text-left text-fg-subtle">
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
                      {Object.entries(bundle.manifest.files).map(([p, f]) => {
                        const tag = diff.added.includes(p)
                          ? 'new'
                          : diff.changed.includes(p)
                            ? 'changed'
                            : null
                        return (
                          <tr key={p}>
                            <td className="px-3 py-2">
                              <span className="flex items-center gap-2 font-mono">
                                <FileCode2 className="size-3.5 shrink-0 text-fg-subtle" />
                                <span className="truncate">{p}</span>
                                {tag && (
                                  <Badge tone={tag === 'new' ? 'brand' : 'warn'} size="sm">
                                    {tag}
                                  </Badge>
                                )}
                              </span>
                            </td>
                            <td className="hidden px-3 py-2 sm:table-cell">
                              <Hash value={f.sha256} copy={false} />
                            </td>
                            <td className="tabular px-3 py-2 text-right font-mono text-fg-muted">
                              {formatBytes(f.size)}
                            </td>
                          </tr>
                        )
                      })}
                      {diff.removed.map((p) => (
                        <tr key={p} className="text-fg-subtle line-through">
                          <td className="px-3 py-2 font-mono" colSpan={3}>
                            {p}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {external.length > 0 && (
                  <div className="flex gap-2.5 rounded-lg border border-warn-line bg-warn-soft p-3 text-[13px] text-warn">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="font-medium">This build loads code from other origins</p>
                      <p className="mt-0.5 opacity-90">
                        Verifiers will block {external.join(', ')} unless the exact URLs are added to the
                        manifest. Bundle them instead if you can.
                      </p>
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="What signers approve"
                description="Two hashes commit to every byte above. The circuit approves these, and uploads must match them."
              />
              <CardBody className="space-y-4">
                <dl className="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-[auto_1fr]">
                  <dt className="text-fg-muted">Manifest SHA-256</dt>
                  <dd>
                    <Hash value={bundle.manifestSha256} />
                  </dd>
                  <dt className="text-fg-muted">Upload root</dt>
                  <dd>
                    <Hash value={bundle.uploadRoot} />
                  </dd>
                  <dt className="text-fg-muted">Size</dt>
                  <dd className="tabular">
                    {formatBytes(bundle.files.reduce((a, f) => a + f.data.length, 0))} in{' '}
                    {plural(bundle.chunks.length, 'chunk')}
                  </dd>
                  <dt className="text-fg-muted">Goes live</dt>
                  <dd>
                    after {c.report?.cases.delayElapsed.minSigners ?? 'enough'} approvals and{' '}
                    {formatDuration(c.state.delay)}, unless a guardian vetoes
                  </dd>
                </dl>
                <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-end">
                  {!c.role.isSigner && (
                    <p className="text-[13px] text-fg-muted sm:mr-auto">
                      {c.role.address
                        ? 'Only signers can propose a release.'
                        : 'Connect a signer wallet to propose.'}
                    </p>
                  )}
                  {!c.role.address && <WalletButton />}
                  <Button
                    size="lg"
                    disabled={!c.role.isSigner || !!versionError || !!originError || busy}
                    loading={pending !== null}
                    onClick={propose}
                  >
                    <Send /> Propose release v{bundle.version}
                  </Button>
                </div>
              </CardBody>
            </Card>
          </motion.div>
        )}

        {step === 3 && bundle && (
          <motion.div key="done" {...slide}>
            <Card className="overflow-hidden">
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <motion.span
                  initial={{ scale: 0.4, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 16 }}
                  className="flex size-14 items-center justify-center rounded-2xl bg-ok text-white shadow-lg"
                >
                  <PartyPopper className="size-7" />
                </motion.span>
                <h2 className="mt-5 text-2xl font-semibold tracking-tight">
                  Release v{bundle.version} proposed
                </h2>
                <p className="mt-2 max-w-md text-[14.5px] text-fg-muted">
                  Your approval is counted. Share the proposal with the other signers; once the circuit
                  approves and it is executed, upload the files from the Releases tab. The build is saved in
                  this browser.
                </p>
                <div className="mt-7 flex gap-2">
                  <Button asChild>
                    <Link to={`${c.base}/proposals/${proposedId}`}>
                      Open proposal #{proposedId} <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
