/** 0x1234…abcd */
export function shortAddress(a?: string | null, head = 6, tail = 4) {
  if (!a) return ''
  return a.length <= head + tail + 1 ? a : `${a.slice(0, head)}…${a.slice(-tail)}`
}

export const shortHash = (h?: string | null) => shortAddress(h, 10, 6)

const UNITS: [number, string, string][] = [
  [86_400, 'day', 'd'],
  [3_600, 'hour', 'h'],
  [60, 'minute', 'm'],
  [1, 'second', 's'],
]

/** 172800 -> "48 hours", 5400 -> "1 hour 30 minutes" */
export function formatDuration(seconds: number, { compact = false, parts = 2 } = {}) {
  let s = Math.max(0, Math.round(seconds))
  if (s === 0) return compact ? '0s' : 'no delay'
  // below three days, hours read better than days for a release delay ("48 hours")
  const units = s >= 3 * 86_400 ? UNITS : UNITS.slice(1)
  const out: string[] = []
  for (const [size, long, short] of units) {
    if (out.length >= parts) break
    const n = Math.floor(s / size)
    if (n > 0) {
      out.push(compact ? `${n}${short}` : `${n} ${long}${n === 1 ? '' : 's'}`)
      s -= n * size
    }
  }
  return out.join(' ')
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** unix seconds -> "3 minutes ago" / "in 2 days" */
export function relativeTime(unix: number, now = Date.now() / 1000) {
  const diff = unix - now
  const abs = Math.abs(diff)
  for (const [size, long] of UNITS) {
    if (abs >= size || size === 1) return rtf.format(Math.round(diff / size), long as Intl.RelativeTimeFormatUnit)
  }
  return ''
}

const dtf = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })
export const absoluteTime = (unix: number) => dtf.format(new Date(unix * 1000))

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
