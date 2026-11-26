import { ArrowUpRight, FileStack, History, Plus, Undo2 } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Hash } from '@/components/ui/identity'
import { Reveal } from '@/components/ui/motion'
import { Tooltip } from '@/components/ui/overlays'
import { Badge, Card, CardBody, CardHeader, EmptyState, Skeleton } from '@/components/ui/primitives'
import { PINS, gateway } from '@/config/network'
import { TimeAgo } from '@/features/gate/components'
import { encodeGateCall, useGateWrite, useReleases } from '@/features/gate/hooks'
import { ReleaseHealth, useReleaseHealth } from '@/features/gate/release-health'
import { UploadPanel } from '@/features/release/upload-panel'
import { useConsole } from './layout'

export default function Releases() {
  const c = useConsole()
  const releases = useReleases(c.gate, c.state)
  const current = releases.data?.find((r) => r.current)
  const health = useReleaseHealth(c.state.container, current?.version, current?.manifestSha256)
  const prevVersion = releases.data?.filter((r) => r.version < (current?.version ?? 0)).sort((a, b) => b.version - a.version)[0]?.version
  const prev = useReleaseHealth(c.state.container, health.missingManifest ? prevVersion : undefined, undefined)
  const { send, pending } = useGateWrite(c.gate)
  const navigate = useNavigate()
  const pin = PINS.find((p) => p.name === c.identity.name)
  const uploaded = useMemo(() => new Set(health.files?.filter((f) => f.uploaded).map((f) => f.path) ?? []), [health.files])
  const complete = health.total > 0 && health.done === health.total

  const meta = {
    name: health.manifest.data?.name ?? prev.manifest.data?.name ?? c.label,
    origins: health.manifest.data?.origins ?? prev.manifest.data?.origins ?? (pin ? [pin.origin] : []),
  }

  const rollback = async (index: number, version: number) => {
    const r = await send(`Propose rollback to v${version}`, 'propose', [c.gate, 0n, encodeGateCall('rollback', [BigInt(index)])], {
      success: `Rollback to v${version} proposed`,
    })
    if (r) navigate(`${c.base}/proposals`)
  }

  if (releases.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  if (!releases.data?.length)
    return (
      <Card>
        <EmptyState
          icon={<FileStack />}
          title="No releases yet"
          description="Propose the first release: select your build folder, review what changes, and send it to your signers."
          action={
            <Button asChild>
              <Link to={`${c.base}/releases/new`}>
                <Plus /> New release
              </Link>
            </Button>
          }
        />
      </Card>
    )

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        <Reveal>
          <Card className="overflow-hidden">
            <CardHeader title="History" description="Every release the circuit has approved. Only the current one may be uploaded." />
            <ol className="mt-4 divide-y divide-line border-t border-line">
              {releases.data.map((r) => (
                <li key={r.index} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-sunken font-mono text-[13px] font-semibold">
                      v{r.version}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-[14px] font-medium">Release v{r.version}</p>
                        {r.current && (
                          <Badge tone="ok" size="sm" dot>
                            Live
                          </Badge>
                        )}
                      </div>
                      <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-fg-muted">
                        Approved <TimeAgo ts={r.approvedAt} now={c.now} /> ·{' '}
                        <Link to={`${c.base}/proposals/${r.proposalId}`} className="hover:text-fg hover:underline">
                          proposal #{r.proposalId}
                        </Link>{' '}
                        · <Hash value={r.manifestSha256} />
                      </p>
                    </div>
                  </div>
                  {!r.current && c.role.isSigner && (
                    <Tooltip content="Propose making this approved release current again. It goes through the circuit like any change.">
                      <Button variant="secondary" size="sm" loading={pending === `Propose rollback to v${r.version}`} onClick={() => rollback(r.index, r.version)}>
                        <Undo2 /> Roll back
                      </Button>
                    </Tooltip>
                  )}
                </li>
              ))}
            </ol>
          </Card>
        </Reveal>
      </div>

      <div className="space-y-6">
        {current && (
          <Reveal delay={0.05}>
            <Card>
              <CardHeader
                title={`Live: v${current.version}`}
                description={complete ? 'Every approved file is in the DeWEB container.' : 'Approved. Upload it so verifiers and the DeWEB copy can serve it.'}
                action={
                  complete ? (
                    <Badge tone="ok" size="sm">
                      Complete
                    </Badge>
                  ) : (
                    <Badge tone="warn" size="sm">
                      Uploading
                    </Badge>
                  )
                }
              />
              <CardBody className="space-y-5">
                {complete ? (
                  <>
                    <ReleaseHealth health={health} />
                    <Button asChild variant="secondary" className="w-full">
                      <a href={gateway(c.identity.name)} target="_blank" rel="noreferrer">
                        Open the verified copy <ArrowUpRight />
                      </a>
                    </Button>
                  </>
                ) : (
                  <UploadPanel
                    gate={c.gate}
                    release={{ ...current, ...meta }}
                    uploaded={uploaded}
                    canUpload={c.role.isSigner || c.role.isUploader}
                  />
                )}
              </CardBody>
            </Card>
          </Reveal>
        )}
        <Reveal delay={0.08}>
          <Card className="p-5">
            <p className="flex items-center gap-2 text-[13.5px] font-medium">
              <History className="size-4 text-fg-subtle" /> Rollbacks are releases too
            </p>
            <p className="mt-1.5 text-[13px] text-fg-muted">
              Making an older release current needs the same approvals, delay and veto window as shipping a new one. An attacker with
              one key can’t quietly roll you back to a vulnerable build.
            </p>
          </Card>
        </Reveal>
      </div>
    </div>
  )
}
