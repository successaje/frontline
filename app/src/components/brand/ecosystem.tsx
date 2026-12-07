import type { SVGProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * Marks of the projects Frontline is built on and works with, drawn as vectors so they stay sharp
 * and follow the theme. They identify integrations; they do not imply endorsement.
 */

type MarkProps = SVGProps<SVGSVGElement> & { title?: string }

function Svg({ title, children, className, ...rest }: MarkProps & { viewBox: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      className={cn('shrink-0', className)}
      {...rest}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  )
}

/** The five-square X shared by OKX and X Layer, on a 3 × 3 grid of 8-unit cells. */
const X_CELLS = [
  [0, 0],
  [16, 0],
  [8, 8],
  [0, 16],
  [16, 16],
] as const

export function OkxMark({ title = 'OKX', ...p }: MarkProps) {
  return (
    <Svg viewBox="0 0 24 24" title={title} {...p}>
      {X_CELLS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={8} height={8} rx={0.7} fill="currentColor" />
      ))}
    </Svg>
  )
}

/** X Layer: the OKX X, its right-hand squares trailing off into layers. */
export function XLayerMark({ title = 'X Layer', ...p }: MarkProps) {
  return (
    <Svg viewBox="0 0 30 24" title={title} {...p}>
      {X_CELLS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={8} height={8} rx={0.7} fill="currentColor" />
      ))}
      {[0, 16].map((y) => (
        <g key={y} fill="currentColor">
          <rect x={25} y={y} width={2} height={8} rx={0.4} opacity={0.55} />
          <rect x={28.2} y={y} width={1.4} height={8} rx={0.4} opacity={0.3} />
        </g>
      ))}
    </Svg>
  )
}

/** The OKX Wallet app icon. */
export function OkxWalletIcon({ title = 'OKX Wallet', ...p }: MarkProps) {
  return (
    <Svg viewBox="0 0 32 32" title={title} {...p}>
      <rect width={32} height={32} rx={8} fill="#b2ef5b" />
      {X_CELLS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={7 + x * 0.75} y={7 + y * 0.75} width={5.6} height={5.6} rx={1.2} fill="#0b0b0b" />
      ))}
    </Svg>
  )
}

/** TapeOut: two mirrored dies facing each other. */
export function TapeOutMark({ title = 'TapeOut', ...p }: MarkProps) {
  return (
    <Svg viewBox="-10 -10 302 265" title={title} {...p}>
      <g fill="none" stroke="currentColor" strokeWidth={20} strokeLinejoin="miter">
        <path d="M4 4 L131 71 L131 167 L4 241 Z" />
        <path d="M278 4 L151 71 L151 167 L278 241 Z" />
      </g>
    </Svg>
  )
}

/** dRPC's isometric mark, in its own greens. */
export function DrpcMark({ title = 'dRPC', ...p }: MarkProps) {
  return (
    <Svg viewBox="0 0 39 46" title={title} {...p}>
      <path d="M0.0285645 34.0044L6.37692 30.3364L12.7253 34.0044L6.37692 37.6723L0.0285645 34.0044Z" fill="#49FF87" />
      <path d="M6.3772 8.3645L12.7256 11.9972V34.0048L6.3772 30.3368V8.3645Z" fill="#33B05D" />
      <path d="M6.37692 8.3645L0.0285645 11.9972V34.0046L6.37692 30.3367V8.3645Z" fill="#41E278" />
      <path d="M19.0734 1.00049L19.0757 8.33231L12.725 11.9962L12.7227 4.66436L19.0734 1.00049Z" fill="#49FF87" />
      <path d="M38.105 19.318L38.1332 12.0038L19.074 1L19.0759 8.33155L38.105 19.318Z" fill="#41E278" />
      <path d="M38.1037 19.3185L31.7835 23L12.7244 11.9962L12.7252 11.9947L19.0754 8.33252L38.1037 19.3185Z" fill="#33B05D" />
      <path d="M31.7849 23.0007L31.7826 30.3325L38.1333 33.9964L38.1357 26.6646L31.7849 23.0007Z" fill="#49FF87" />
      <path d="M12.7535 41.3186L19.0737 45.0001L38.1329 33.9963L31.7824 30.3325L12.7535 41.3186Z" fill="#33B05D" />
      <path d="M12.7545 41.3187L12.7263 34.0046L31.7847 23.0012L31.7823 30.3325L12.7545 41.3187Z" fill="#41E278" />
    </Svg>
  )
}

/** The mark for an RPC operator by name, or nothing for an unknown one. */
export function OperatorMark({ name, className }: { name: string; className?: string }) {
  if (/okx/i.test(name)) return <OkxMark className={cn('text-fg', className)} title="" />
  if (/drpc/i.test(name)) return <DrpcMark className={className} title="" />
  return null
}
