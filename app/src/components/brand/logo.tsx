import { cn } from '@/lib/utils'

/** The mark is a NAND gate turned on its side, which is also a shield: the circuit is the guard. */
export function LogoMark({ className, title = 'Frontline' }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('size-7', className)}
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    >
      <path
        className="fill-brand"
        d="M8 4.5h16A1.5 1.5 0 0 1 25.5 6v8.5a9.5 9.5 0 0 1-19 0V6A1.5 1.5 0 0 1 8 4.5z"
      />
      <circle className="fill-brand" cx="16" cy="27.6" r="2.1" />
      <path
        fill="none"
        className="stroke-brand-fg"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.3"
        d="m11.4 13.4 3.2 3.2 6-6.3"
      />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark className="size-[26px]" title="" />
      <span className="text-[17px] font-semibold tracking-[-0.03em]">Frontline</span>
    </span>
  )
}
