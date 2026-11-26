import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { Spinner } from './primitives'

export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 items-center justify-center gap-2 font-medium whitespace-nowrap select-none',
    'transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out',
    'focus-visible:ring-ring focus-visible:ring-[3px] focus-visible:outline-none',
    'disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'bg-brand text-brand-fg shadow-sm hover:bg-brand-hover shadow-[inset_0_1px_0_0_rgb(255_255_255/0.14),0_1px_2px_0_rgb(0_0_0/0.12)]',
        secondary: 'border border-line bg-surface text-fg shadow-xs hover:border-line-strong hover:bg-bg-subtle',
        ghost: 'text-fg-muted hover:bg-bg-subtle hover:text-fg',
        soft: 'bg-brand-soft text-brand hover:bg-brand-soft/70',
        danger: 'bg-bad text-white shadow-sm hover:bg-bad/90',
        'danger-soft': 'border border-bad-line bg-bad-soft text-bad hover:bg-bad-soft/70',
        inverse: 'bg-fg text-fg-inverse shadow-sm hover:bg-fg/90',
        link: 'h-auto px-0 text-brand underline-offset-4 hover:underline active:scale-100',
      },
      size: {
        xs: 'h-7 rounded-sm px-2.5 text-xs [&_svg]:size-3.5',
        sm: 'h-8 rounded-md px-3 text-[13px] [&_svg]:size-4',
        md: 'h-9 rounded-md px-4 text-sm [&_svg]:size-4',
        lg: 'h-11 rounded-lg px-5 text-[15px] [&_svg]:size-[18px]',
        icon: 'size-9 rounded-md [&_svg]:size-[18px]',
        'icon-sm': 'size-8 rounded-md [&_svg]:size-4',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean }

export function Button({ className, variant, size, asChild, loading, disabled, children, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && (
            <span className="absolute inset-0 flex items-center justify-center">
              <Spinner className="size-4" />
            </span>
          )}
          <span className={cn('inline-flex items-center gap-2', loading && 'invisible')}>{children}</span>
        </>
      )}
    </Comp>
  )
}
