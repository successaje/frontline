import { FolderUp } from 'lucide-react'
import { motion } from 'motion/react'
import { useRef, useState } from 'react'
import { Spinner } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { readDropped, readFileList, type PickedFile } from './bundle'

/** Pick or drop a build folder (the output of `npm run build`). */
export function FolderDrop({
  onFiles,
  busy,
  title = 'Drop your build folder',
  hint = 'The folder your bundler outputs (dist, build, out). It must contain index.html.',
  className,
}: {
  onFiles: (files: PickedFile[]) => void
  busy?: boolean
  title?: string
  hint?: string
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <motion.div
      animate={{ scale: over ? 1.01 : 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={async (e) => {
        e.preventDefault()
        setOver(false)
        if (e.dataTransfer.items.length) onFiles(await readDropped(e.dataTransfer.items))
      }}
      className={cn(
        'relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors',
        over ? 'border-brand bg-brand-soft/50' : 'border-line-strong bg-bg-subtle hover:border-fg-subtle',
        className,
      )}
    >
      <span className={cn('flex size-12 items-center justify-center rounded-xl border bg-surface shadow-sm transition-colors', over ? 'border-brand-line text-brand' : 'border-line text-fg-muted')}>
        {busy ? <Spinner className="size-5" /> : <FolderUp className="size-5" />}
      </span>
      <p className="mt-4 text-[15px] font-semibold">{busy ? 'Hashing files…' : title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-fg-muted">{hint}</p>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="mt-5 rounded-md border border-line bg-surface px-3.5 py-2 text-[13px] font-medium shadow-xs transition-colors hover:bg-bg-subtle focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
      >
        Choose folder
      </button>
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-label="Build folder"
        webkitdirectory=""
        multiple
        onChange={async (e) => {
          if (e.target.files?.length) onFiles(await readFileList(e.target.files))
          e.target.value = ''
        }}
      />
    </motion.div>
  )
}
