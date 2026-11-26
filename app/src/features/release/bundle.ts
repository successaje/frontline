import { buildReleaseFromFiles, buildUploadPlan, type Manifest, type ReleaseFile, type UploadChunk } from '@core/release-core.mjs'
import type { Hex } from 'viem'
import { idbGet, idbSet } from '@/lib/idb'

export interface Bundle {
  version: number
  name: string
  origins: string[]
  manifest: Manifest
  manifestSha256: Hex
  uploadRoot: Hex
  files: ReleaseFile[]
  chunks: UploadChunk[]
}

export interface PickedFile {
  path: string
  data: Uint8Array
}

/** Strip the folder the user picked ("dist/index.html" -> "index.html"). */
export function stripRoot(files: PickedFile[]): PickedFile[] {
  if (files.some((f) => f.path === 'index.html')) return files
  const first = files[0]?.path.split('/')[0]
  if (first && files.every((f) => f.path.startsWith(`${first}/`))) return files.map((f) => ({ ...f, path: f.path.slice(first.length + 1) }))
  return files
}

export async function readFileList(list: FileList | File[]): Promise<PickedFile[]> {
  const files = await Promise.all(
    [...list].map(async (f) => ({
      path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
      data: new Uint8Array(await f.arrayBuffer()),
    })),
  )
  return stripRoot(files)
}

/** Read a dropped folder (DataTransferItem entries) recursively. */
export async function readDropped(items: DataTransferItemList): Promise<PickedFile[]> {
  const out: PickedFile[] = []
  const walk = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej))
      out.push({ path: prefix + entry.name, data: new Uint8Array(await file.arrayBuffer()) })
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      let batch: FileSystemEntry[]
      do {
        batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej))
        for (const e of batch) await walk(e, `${prefix}${entry.name}/`)
      } while (batch.length)
    }
  }
  const entries = [...items].map((i) => i.webkitGetAsEntry()).filter((e): e is FileSystemEntry => !!e)
  for (const e of entries) await walk(e, '')
  return stripRoot(out)
}

export async function makeBundle(files: PickedFile[], opts: { name: string; version: number; origins: string[] }): Promise<Bundle> {
  const rel = await buildReleaseFromFiles(files, opts)
  const plan = buildUploadPlan(rel.files)
  return {
    version: opts.version,
    name: opts.name,
    origins: opts.origins,
    manifest: rel.manifest,
    manifestSha256: rel.manifestSha256,
    uploadRoot: plan.root,
    files: rel.files,
    chunks: plan.chunks,
  }
}

/** Saved under its upload root, so the upload can resume after approvals, in this browser. */
export const saveBundle = (b: Bundle) =>
  idbSet(`bundle:${b.uploadRoot.toLowerCase()}`, { version: b.version, name: b.name, origins: b.origins, files: b.files.filter((f) => !f.path.startsWith('frontline/')).map((f) => ({ path: f.path, data: f.data })) })

export async function loadBundle(root: Hex): Promise<Bundle | null> {
  const s = await idbGet<{ version: number; name: string; origins: string[]; files: PickedFile[] }>(`bundle:${root.toLowerCase()}`)
  if (!s) return null
  const b = await makeBundle(s.files, s)
  return b.uploadRoot === root ? b : null
}

/** External scripts and stylesheets a page would load from other origins: each must be listed in the manifest. */
export function externalRefs(files: ReleaseFile[]) {
  const dec = new TextDecoder()
  const refs = new Set<string>()
  for (const f of files) {
    if (!f.contentType.startsWith('text/html')) continue
    const html = dec.decode(f.data)
    for (const m of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*["'](https?:)?\/\/([^"']+)["']/gi)) refs.add(`//${m[2]}`)
  }
  return [...refs]
}

export function diffManifests(prev: Manifest | undefined, next: Manifest) {
  const a = prev?.files ?? {}
  const b = next.files
  const added = Object.keys(b).filter((k) => !(k in a))
  const removed = Object.keys(a).filter((k) => !(k in b))
  const changed = Object.keys(b).filter((k) => k in a && a[k]!.sha256 !== b[k]!.sha256)
  return { added, removed, changed, unchanged: Object.keys(b).length - added.length - changed.length }
}
