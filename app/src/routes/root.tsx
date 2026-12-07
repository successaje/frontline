import { AlertTriangle, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion, useIsPresent } from 'motion/react'
import { Suspense, useEffect, useRef } from 'react'
import {
  isRouteErrorResponse,
  Link,
  ScrollRestoration,
  useLocation,
  useNavigation,
  useOutlet,
  useRouteError,
} from 'react-router'
import { CommandPaletteProvider } from '@/components/layout/command-palette'
import { SiteFooter, SiteHeader } from '@/components/layout/site-shell'
import { Button } from '@/components/ui/button'
import { EASE_OUT } from '@/components/ui/motion'
import { Container, EmptyState, Spinner } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

function RouteProgress() {
  const nav = useNavigation()
  const busy = nav.state !== 'idle'
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-gradient-to-r from-brand via-brand to-signal-hi transition-[transform,opacity] duration-500 ease-out',
        busy ? 'scale-x-75 opacity-100' : 'scale-x-100 opacity-0',
      )}
    />
  )
}

function SkipLink() {
  return (
    <a
      href="#main"
      // handled here: in a hash-routed build, following "#main" would be read as a route
      onClick={(e) => {
        e.preventDefault()
        document.getElementById('main')?.focus()
      }}
      className="fixed top-3 left-3 z-[60] -translate-y-16 rounded-md bg-fg px-3 py-2 text-sm text-fg-inverse transition-transform focus:translate-y-0"
    >
      Skip to content
    </a>
  )
}

/**
 * The live outlet while the section is on screen; once it starts animating out, the last page it
 * showed, so the outgoing page leaves intact instead of flashing the next one. Freezing it for the
 * whole section would also freeze the route context: nested navigation would never update.
 */
function FrozenOutlet() {
  const outlet = useOutlet()
  const present = useIsPresent()
  const lastRef = useRef(outlet)
  // the previous render's page is exactly what must stay on screen while exiting, hence a ref read in render
  /* oxlint-disable react/refs */
  if (present) lastRef.current = outlet
  return lastRef.current
  /* oxlint-enable react/refs */
}

function PageFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-32 text-fg-subtle">
      <Spinner className="size-5" />
    </div>
  )
}

export function RootLayout() {
  const { pathname } = useLocation()
  const section = pathname.split('/')[1] ?? ''
  const stage = pathname === '/' // the landing page is an immersive full-bleed stage, in either theme
  const workspace = section === 'designer' // full-bleed tool: no footer

  useEffect(() => {
    document.getElementById('main')?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <CommandPaletteProvider>
      <div className={cn('flex min-h-dvh flex-col', stage && 'bg-stage text-fg')}>
        <SkipLink />
        <RouteProgress />
        {/* the designer is a full-bleed tool with its own top bar */}
        {!workspace && <SiteHeader stage={stage} />}
        <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -6, filter: 'blur(4px)', transition: { duration: 0.16 } }}
              transition={{ duration: 0.38, ease: EASE_OUT }}
              className="flex flex-1 flex-col"
            >
              <Suspense fallback={<PageFallback />}>
                <FrozenOutlet />
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        {!workspace && <SiteFooter />}
        <ScrollRestoration />
      </div>
    </CommandPaletteProvider>
  )
}

export function RouteError() {
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  return (
    <CommandPaletteProvider>
      <div className="flex min-h-dvh flex-col">
        <SiteHeader />
        <Container className="flex flex-1 items-center justify-center py-24">
          <EmptyState
            icon={<AlertTriangle />}
            title={notFound ? 'Page not found' : 'Something went wrong'}
            description={
              notFound
                ? 'There is nothing at this address.'
                : error instanceof Error
                  ? error.message
                  : 'An unexpected error stopped this page from rendering.'
            }
            action={
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => location.reload()}>
                  <RotateCcw /> Reload
                </Button>
                <Button asChild>
                  <Link to="/">Go home</Link>
                </Button>
              </div>
            }
          />
        </Container>
      </div>
    </CommandPaletteProvider>
  )
}
