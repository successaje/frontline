import type { ReactNode } from 'react'
import { Container, Eyebrow } from '@/components/ui/primitives'
import { Reveal } from '@/components/ui/motion'
import { cn } from '@/lib/utils'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('border-b border-line bg-bg-subtle/50', className)}>
      <Container className="flex flex-col gap-6 py-10 sm:py-12 lg:flex-row lg:items-end lg:justify-between">
        <Reveal className="max-w-2xl space-y-3" y={8}>
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-[2.5rem] sm:leading-[1.1]">{title}</h1>
          {description && <p className="text-[15px] text-fg-muted sm:text-base">{description}</p>}
        </Reveal>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </Container>
    </div>
  )
}
