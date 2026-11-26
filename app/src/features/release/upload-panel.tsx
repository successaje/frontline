import { useQueryClient } from '@tanstack/react-query'
import { Check, CircleDashed, CloudUpload, LoaderCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { toHex, type Address, type Hex } from 'viem'
import { usePublicClient, useWriteContract } from 'wagmi'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/primitives'
import { gateAbi } from '@/config/abi'
import { useUploadStatus } from '@/features/gate/hooks'
import { formatBytes, plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { FolderDrop } from './dropzone'
import { loadBundle, makeBundle, saveBundle, type Bundle, type PickedFile } from './bundle'

const PER_TX = 3 // chunks per transaction: about 72 KB of calldata

export function UploadPanel({
  gate,
  container,
  release,
  canUpload,
  onDone,
}: {
  gate: Address
  container: Address
  release: { version: number; uploadRoot: Hex; manifestSha256: Hex; name: string; origins: string[] }
  canUpload: boolean
  onDone?: () => void
}) {
  const [bundle, setBundle] = useState<Bundle | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ sent: number; total: number; current?: string } | null>(null)
  const write = useWriteContract()
  const pc = usePublicClient()
  const qc = useQueryClient()

  useEffect(() => {
    void loadBundle(release.uploadRoot).then(setBundle)
  }, [release.uploadRoot])

  const pick = async (files: PickedFile[]) => {
    setBusy(true)
    try {
      const b = await makeBundle(files, { name: release.name, version: release.version, origins: release.origins })
      if (b.uploadRoot !== release.uploadRoot) {
        toast.error('This folder is not the approved build', {
          description: 'Its upload root differs from the one the circuit approved. Pick the exact folder that was proposed.',
        })
        return
      }
      await saveBundle(b)
      setBundle(b)
      toast.success('Build matches the approved release')
    } catch (e) {
      toast.error('Could not read the folder', { description: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  // what is already in the container, byte-exact: unchanged files are never sent twice
  const status = useUploadStatus(
    container,
    bundle?.files.map((f) => ({ path: f.path, sha256: f.sha256, size: f.data.length })),
  )
  const uploaded = useMemo(() => new Set(status.data?.filter((f) => f.uploaded).map((f) => f.path) ?? []), [status.data])
  const todo = status.data ? (bundle?.chunks.filter((c) => !uploaded.has(c.path)) ?? []) : []
  const files = bundle ? [...new Set(bundle.chunks.map((c) => c.path))] : []

  const upload = async () => {
    if (!bundle || !pc) return
    const batches: (typeof todo)[] = []
    for (let i = 0; i < todo.length; i += PER_TX) batches.push(todo.slice(i, i + PER_TX))
    setProgress({ sent: 0, total: todo.length })
    try {
      for (const batch of batches) {
        setProgress((p) => p && { ...p, current: batch.map((c) => c.path).join(', ') })
        const hash = await write.mutateAsync({
          address: gate,
          abi: gateAbi,
          functionName: 'upload',
          args: [
            batch.map((c) => ({
              path: c.path,
              contentType: c.contentType,
              fileSha256: c.fileSha256,
              fileSize: c.fileSize,
              chunkIndex: c.chunkIndex,
              chunkCount: c.chunkCount,
              data: toHex(c.data),
            })),
            batch.map((c) => c.proof),
          ],
        })
        const r = await pc.waitForTransactionReceipt({ hash })
        if (r.status !== 'success') throw new Error('An upload transaction reverted')
        setProgress((p) => p && { ...p, sent: p.sent + batch.length })
      }
      toast.success(`Release v${release.version} is on DeWEB`, { description: `${plural(files.length, 'file')} written to the container.` })
      await qc.invalidateQueries({ queryKey: ['upload-status'] })
      await status.refetch()
      await qc.invalidateQueries({ queryKey: ['manifest'] })
      onDone?.()
    } catch (e) {
      const msg = (e as { shortMessage?: string; message: string }).shortMessage ?? (e as Error).message
      if (!/reject|denied/i.test(msg)) toast.error('Upload stopped', { description: `${msg.split('\n')[0]} You can resume: finished files are kept.` })
    } finally {
      setProgress(null)
    }
  }

  if (bundle === undefined || (bundle && !status.data)) return <div className="skeleton h-28 rounded-xl" />
  if (!bundle)
    return (
      <FolderDrop
        busy={busy}
        onFiles={pick}
        title={`Select the build of v${release.version}`}
        hint="This browser doesn’t have the approved build. Choose the same folder that was proposed; Frontline checks it against the approved upload root."
      />
    )

  const pct = progress ? (progress.sent / Math.max(1, progress.total)) * 100 : ((bundle.chunks.length - todo.length) / bundle.chunks.length) * 100
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-fg-muted">
          {plural(files.length, 'file')} · {plural(bundle.chunks.length, 'chunk')} · {formatBytes(bundle.files.reduce((a, f) => a + f.data.length, 0))}
        </span>
        <span className="font-medium tabular">{Math.round(pct)}%</span>
      </div>
      <Progress value={pct} tone={todo.length === 0 ? 'ok' : 'brand'} />
      <ul tabIndex={0} aria-label="Files to upload" className="max-h-64 space-y-1 overflow-auto rounded outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
        {files.map((f) => {
          const done = uploaded.has(f)
          const active = progress?.current?.split(', ').includes(f)
          return (
            <li key={f} className="flex items-center gap-2 text-[12.5px]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={done ? 'd' : active ? 'a' : 'p'} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex">
                  {done ? <Check className="size-3.5 text-ok" strokeWidth={2.5} /> : active ? <LoaderCircle className="size-3.5 animate-spin text-brand" /> : <CircleDashed className="size-3.5 text-fg-subtle" />}
                </motion.span>
              </AnimatePresence>
              <span className={cn('min-w-0 flex-1 truncate font-mono', done ? 'text-fg' : 'text-fg-muted')}>{f}</span>
            </li>
          )
        })}
      </ul>
      {todo.length > 0 && (
        <Button className="w-full" loading={!!progress} disabled={!canUpload} onClick={upload}>
          <CloudUpload /> Upload {plural(todo.length, 'chunk')} in {plural(Math.ceil(todo.length / PER_TX), 'transaction')}
        </Button>
      )}
      {!canUpload && todo.length > 0 && <p className="text-center text-[12.5px] text-fg-subtle">Connect a signer or uploader wallet to upload.</p>}
    </div>
  )
}
