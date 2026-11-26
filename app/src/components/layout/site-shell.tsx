import { Menu as MenuIcon, Monitor, Moon, Sun } from 'lucide-react'
import { GitHubIcon } from '@/components/brand/icons'
import { motion, useMotionValueEvent, useScroll } from 'motion/react'
import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { Dialog, DialogTrigger, Menu, MenuContent, MenuItem, MenuTrigger, SheetContent, Tooltip } from '@/components/ui/overlays'
import { Badge, Container } from '@/components/ui/primitives'
import { IS_FORK, NETWORK } from '@/config/network'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { WalletButton } from './wallet'

export const NAV = [
  { to: '/check', label: 'Check a site' },
  { to: '/designer', label: 'Policy designer' },
  { to: '/console', label: 'Console' },
  { to: '/docs', label: 'Docs' },
]
export const REPO = 'https://github.com/successaje/frontline'

export function ThemeMenu() {
  const { preference, resolved, setPreference } = useTheme()
  const Icon = resolved === 'dark' ? Moon : Sun
  return (
    <Menu>
      <Tooltip content="Theme">
        <MenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Change theme">
            <Icon />
          </Button>
        </MenuTrigger>
      </Tooltip>
      <MenuContent className="min-w-36">
        {(
          [
            ['light', 'Light', Sun],
            ['dark', 'Dark', Moon],
            ['system', 'System', Monitor],
          ] as const
        ).map(([v, label, I]) => (
          <MenuItem key={v} onSelect={() => setPreference(v)} className={cn(preference === v && 'font-medium')}>
            <I /> {label}
            {preference === v && <span className="ml-auto size-1.5 rounded-full bg-brand" />}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}

export function NetworkBadge() {
  return (
    <Tooltip
      content={
        IS_FORK
          ? 'A local fork of X Layer mainnet: real TapeOut contracts, no real funds.'
          : `Reading X Layer (chain ${NETWORK.chainId}) through ${NETWORK.nodes.length} RPC endpoints from ${new Set(NETWORK.nodes.map((n) => n.operator)).size} operators.`
      }
    >
      <Badge tone={IS_FORK ? 'warn' : 'neutral'} size="sm" dot className="hidden sm:inline-flex">
        {IS_FORK ? 'X Layer fork' : 'X Layer'}
      </Badge>
    </Tooltip>
  )
}

export function SiteHeader() {
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 8))

  return (
    <header
      className={cn(
        'sticky top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-300',
        scrolled ? 'border-b border-line bg-bg/80 backdrop-blur-xl backdrop-saturate-150' : 'border-b border-transparent',
      )}
    >
      <Container className="flex h-15 items-center gap-6">
        <Link to="/" className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring" aria-label="Frontline home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn(
                  'relative rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
                  isActive ? 'text-fg' : 'text-fg-muted hover:text-fg',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-md bg-bg-subtle"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    />
                  )}
                  <span className="relative">{n.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <NetworkBadge />
          <ThemeMenu />
          <WalletButton className="hidden sm:inline-flex" />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Open menu">
                <MenuIcon />
              </Button>
            </DialogTrigger>
            <SheetContent title="Menu" className="max-w-xs">
              <nav aria-label="Mobile" className="grid gap-1 p-3" key={pathname}>
                {NAV.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      cn('rounded-lg px-3 py-2.5 text-[15px] font-medium', isActive ? 'bg-bg-subtle text-fg' : 'text-fg-muted')
                    }
                  >
                    {n.label}
                  </NavLink>
                ))}
                <div className="mt-3 border-t border-line pt-4">
                  <WalletButton className="w-full" />
                </div>
              </nav>
            </SheetContent>
          </Dialog>
        </div>
      </Container>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <Container className="grid gap-10 py-12 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-[13px] text-fg-muted">
            Frontend releases approved by an on-chain circuit, verified in the wallet before anyone signs. Built on TapeOut and X
            Layer DeWEB.
          </p>
        </div>
        {[
          {
            title: 'Product',
            links: [
              ['/check', 'Check a site'],
              ['/designer', 'Policy designer'],
              ['/console', 'Console'],
            ],
          },
          {
            title: 'Developers',
            links: [
              ['/docs', 'Documentation'],
              ['/docs#cli', 'CLI'],
              ['/docs#wallets', 'Wallet integration'],
            ],
          },
          {
            title: 'Protocol',
            links: [
              [REPO, 'Source code'],
              ['https://github.com/TapeOutProtocol/TAPs', 'TapeOut TAPs'],
              ['https://github.com/TapeOutProtocol/TapeKit', 'TapeKit'],
            ],
          },
        ].map((col) => (
          <div key={col.title}>
            <h4 className="mb-3 text-xs font-medium text-fg-subtle">{col.title}</h4>
            <ul className="space-y-2">
              {col.links.map(([href, label]) => (
                <li key={href}>
                  {href!.startsWith('http') ? (
                    <a href={href} target="_blank" rel="noreferrer" className="text-[13px] text-fg-muted transition-colors hover:text-fg">
                      {label}
                    </a>
                  ) : (
                    <Link to={href!} className="text-[13px] text-fg-muted transition-colors hover:text-fg">
                      {label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Container>
      <Container className="flex flex-col gap-3 border-t border-line py-6 text-xs text-fg-subtle sm:flex-row sm:items-center sm:justify-between">
        <p>MIT licensed. This app is itself published to X Layer DeWEB, approved by its own circuit.</p>
        <a href={REPO} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-fg">
          <GitHubIcon className="size-3.5" /> successaje/frontline
        </a>
      </Container>
    </footer>
  )
}
