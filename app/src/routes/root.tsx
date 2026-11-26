import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Suspense, useEffect } from 'react'
import { isRouteErrorResponse, Link, Outlet, ScrollRestoration, useLocation, useNavigation, useRouteError } from 'react-router'
import { SiteFooter, SiteHeader } from '@/components/layout/site-shell'
import { Button } from '@/components/ui/button'
import { Container, EmptyState } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

function RouteProgress() {
  const nav = useNavigation()
  const busy = nav.state !== 'idle'
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-brand transition-[transform,opacity] duration-500 ease-out',
        busy ? 'scale-x-75 opacity-100' : 'scale-x-100 opacity-0',
      )}
    />
  )
}

function SkipLink() {
  return (
    <a
      href="#main"
      className="fixed top-3 left-3 z-[60] -translate-y-16 rounded-md bg-fg px-3 py-2 text-sm text-fg-inverse transition-transform focus:translate-y-0"
    >
      Skip to content
    </a>
  )
}

export function RootLayout() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.getElementById('main')?.focus({ preventScroll: true })
  }, [pathname])
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <RouteProgress />
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter />
      <ScrollRestoration />
    </div>
  )
}

export function RouteError() {
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  return (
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
  )
}
