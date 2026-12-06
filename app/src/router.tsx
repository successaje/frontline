import { createBrowserRouter, createHashRouter } from 'react-router'
import { RootLayout, RouteError } from '@/routes/root'

const lazy = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({
  Component: (await load()).default,
})

// DeWEB serves exact file paths with no fallback page, so a build published there uses hash URLs
// (/#/designer): every deep link and reload resolves to index.html. VITE_ROUTER=hash selects it.
const createRouter = import.meta.env.VITE_ROUTER === 'hash' ? createHashRouter : createBrowserRouter

export const router = createRouter([
  {
    path: '/',
    Component: RootLayout,
    ErrorBoundary: RouteError,
    children: [
      { index: true, lazy: lazy(() => import('@/routes/landing')) },
      { path: 'check', lazy: lazy(() => import('@/routes/check')) },
      { path: 'check/:query', lazy: lazy(() => import('@/routes/check')) },
      { path: 'designer', lazy: lazy(() => import('@/routes/designer')) },
      { path: 'docs', lazy: lazy(() => import('@/routes/docs')) },
      { path: 'console', lazy: lazy(() => import('@/routes/console/index')) },
      {
        path: 'console/:name',
        lazy: lazy(() => import('@/routes/console/layout')),
        children: [
          { index: true, lazy: lazy(() => import('@/routes/console/overview')) },
          { path: 'proposals', lazy: lazy(() => import('@/routes/console/proposals')) },
          { path: 'proposals/:id', lazy: lazy(() => import('@/routes/console/proposal')) },
          { path: 'releases', lazy: lazy(() => import('@/routes/console/releases')) },
          { path: 'releases/new', lazy: lazy(() => import('@/routes/console/new-release')) },
          { path: 'policy', lazy: lazy(() => import('@/routes/console/policy')) },
          { path: 'settings', lazy: lazy(() => import('@/routes/console/settings')) },
        ],
      },
      { path: '*', lazy: lazy(() => import('@/routes/not-found')) },
    ],
  },
])
