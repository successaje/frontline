import { Check, CircleDashed } from 'lucide-react'
import { useMemo } from 'react'
import type { Address, Hex } from 'viem'
import { Progress, Skeleton } from '@/components/ui/primitives'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useManifest, useUploadStatus } from './hooks'

/** How much of a release's approved bytes are actually in the DeWEB container. */
export function useReleaseHealth(container: Address | undefined, version: number | undefined, manifestSha256: Hex | undefined) {
  const manifest = useManifest(container, version)
  const files = useMemo(() => {
    if (!manifest.data || !version || !manifestSha256) return undefined
    return [
      { path: `frontline/releases/${version}.json`, sha256: manifestSha256 },
      ...Object.entries(manifest.data.files).map(([p, f]) => ({ path: p.replace(/^\//, ''), sha256: f.sha256, size: f.size })),
    ]
  }, [manifest.data, version, manifestSha256])
  const status = useUploadStatus(container, files)
  const list = status.data
  const done = list?.filter((f) => f.uploaded).length ?? 0
  return { manifest, files: list, done, total: list?.length ?? 0, missingManifest: manifest.isError, loading: manifest.isLoading || status.isLoading }
}

export function ReleaseHealth({ health, className }: { health: ReturnType<typeof useReleaseHealth>; className?: string }) {
  if (health.loading) return <Skeleton className={cn('h-16 w-full', className)} />
  if (health.missingManifest)
    return (
      <div className={cn('rounded-lg border border-warn-line bg-warn-soft p-3 text-[13px] text-warn', className)}>
        Approved, but not uploaded to DeWEB yet. Verifiers reject the site until the manifest lands.
      </div>
    )
  const pct = health.total ? (health.done / health.total) * 100 : 0
  return (
    <div className={cn('space-y-2.5', className)}>
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-fg-muted">On DeWEB</span>
        <span className="font-medium tabular">
          {health.done} / {health.total} files
        </span>
      </div>
      <Progress value={pct} tone={pct === 100 ? 'ok' : 'brand'} />
      <ul className="space-y-1">
        {health.files?.slice(1, 7).map((f) => (
          <li key={f.path} className="flex items-center gap-2 text-[12.5px]">
            {f.uploaded ? <Check className="size-3.5 text-ok" strokeWidth={2.5} /> : <CircleDashed className="size-3.5 text-fg-subtle" />}
            <span className="min-w-0 flex-1 truncate font-mono">{f.path}</span>
            {f.size !== undefined && <span className="font-mono text-fg-subtle tabular">{formatBytes(f.size)}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
