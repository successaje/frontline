import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Code2,
  LayoutDashboard,
  Menu as MenuIcon,
  Monitor,
  Moon,
  Puzzle,
  Search,
  ShieldCheck,
  Sun,
  Terminal,
  Wallet,
  Workflow,
} from 'lucide-react'
import { motion, useMotionValueEvent, useScroll } from 'motion/react'
import { NavigationMenu } from 'radix-ui'
import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { GitHubIcon } from '@/components/brand/icons'
import { OkxMark, TapeOutMark, XLayerMark } from '@/components/brand/ecosystem'
import { Logo, LogoMark } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogTrigger,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  SheetContent,
  Tooltip,
} from '@/components/ui/overlays'
import { Badge, Container, Kbd } from '@/components/ui/primitives'
import { IS_FORK, NETWORK } from '@/config/network'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { useCommandPalette } from './command-palette'
import { WalletButton } from './wallet'

export const REPO = 'https://github.com/successaje/frontline'

export const NAV = [
  { to: '/check', label: 'Check a site' },
  { to: '/designer', label: 'Policy designer' },
  { to: '/console', label: 'Console' },
  { to: '/docs', label: 'Docs' },
]

const PRODUCT = [
  {
    to: '/check',
    icon: ShieldCheck,
    title: 'Check a site',
    body: 'Verify any protected frontend against its approved release.',
  },
  {
    to: '/designer',
    icon: Workflow,
    title: 'Policy designer',
    body: 'Design the circuit that approves your releases.',
  },
  {
    to: '/console',
    icon: LayoutDashboard,
    title: 'Console',
    body: 'Propose, approve, execute and upload releases.',
  },
  {
    to: '/docs#extension',
    icon: Puzzle,
    title: 'Browser extension',
    body: 'Hold signatures until the page is verified.',
  },
]
const DEVELOPERS = [
  {
    to: '/docs',
    icon: BookOpen,
    title: 'Documentation',
    body: 'How releases are approved, published and checked.',
  },
  {
    to: '/docs#cli',
    icon: Terminal,
    title: 'CLI',
    body: 'Build, propose and verify from your terminal or CI.',
  },
  {
    to: '/docs#wallets',
    icon: Wallet,
    title: 'Wallet integration',
    body: 'One zero-dependency verifier for wallets.',
  },
  { href: REPO, icon: Code2, title: 'Source code', body: 'Contracts, app, CLI and extension. MIT.' },
]

export function ThemeMenu() {
  const { preference, resolved, setPreference } = useTheme()
  const Icon = resolved === 'dark' ? Moon : Sun
  return (
    <Menu>
      <Tooltip content="Theme">
        <MenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Change theme" className="rounded-full">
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
          <MenuItem
            key={v}
            onSelect={() => setPreference(v)}
            className={cn(preference === v && 'font-medium')}
          >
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
          : `Reading X Layer (chain ${NETWORK.chainId}) from ${new Set(NETWORK.nodes.map((n) => n.operator)).size} independent RPC operators.`
      }
    >
      <Badge tone={IS_FORK ? 'warn' : 'neutral'} size="sm" dot={IS_FORK} className="hidden gap-1.5 lg:inline-flex">
        {!IS_FORK && <XLayerMark className="h-2.5 w-auto text-fg" />}
        {IS_FORK ? 'Fork' : 'X Layer'}
      </Badge>
    </Tooltip>
  )
}

function MegaLink({
  item,
  onPick,
}: {
  item: (typeof PRODUCT)[number] | (typeof DEVELOPERS)[number]
  onPick?: () => void
}) {
  const inner = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-sunken text-fg-muted transition-colors group-hover:border-brand-line group-hover:text-brand">
        <item.icon className="size-[17px]" />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-[14px] font-medium text-fg">
          {item.title}
          {'href' in item && <ArrowUpRight className="size-3.5 text-fg-subtle" />}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-fg-muted">{item.body}</span>
      </span>
    </>
  )
  const cls =
    'group flex gap-3 rounded-xl p-3 transition-colors outline-none hover:bg-bg-subtle focus-visible:bg-bg-subtle'
  return (
    <NavigationMenu.Link asChild onSelect={onPick}>
      {'href' in item && item.href ? (
        <a href={item.href} target="_blank" rel="noreferrer" className={cls}>
          {inner}
        </a>
      ) : (
        <Link to={(item as { to: string }).to} className={cls}>
          {inner}
        </Link>
      )}
    </NavigationMenu.Link>
  )
}

const triggerCls =
  'group inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-[13.5px] font-medium text-fg-muted transition-colors outline-none hover:text-fg focus-visible:ring-[3px] focus-visible:ring-ring data-[state=open]:text-fg'

function DesktopNav() {
  return (
    <NavigationMenu.Root className="relative hidden md:block" delayDuration={80}>
      <NavigationMenu.List className="flex items-center gap-0.5">
        {(
          [
            ['Product', PRODUCT, 'Protect a frontend'],
            ['Developers', DEVELOPERS, 'Build with Frontline'],
          ] as const
        ).map(([label, items, caption]) => (
          <NavigationMenu.Item key={label}>
            <NavigationMenu.Trigger className={triggerCls}>
              {label}
              <ChevronDown
                className="size-3.5 transition-transform duration-200 group-data-[state=open]:rotate-180"
                aria-hidden
              />
            </NavigationMenu.Trigger>
            {/* absolute + w-max: Radix measures the panel's own size for the viewport, so it never clips */}
            <NavigationMenu.Content className="absolute top-0 left-0 w-max data-[motion=from-end]:animate-in data-[motion=from-end]:fade-in data-[motion=from-end]:slide-in-from-right-4 data-[motion=from-start]:animate-in data-[motion=from-start]:fade-in data-[motion=from-start]:slide-in-from-left-4 data-[motion=to-end]:animate-out data-[motion=to-end]:fade-out data-[motion=to-start]:animate-out data-[motion=to-start]:fade-out">
              <div className="w-[560px] p-2">
                <p className="px-3 pt-2 pb-1 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                  {caption}
                </p>
                <div className="grid grid-cols-2 gap-0.5">
                  {items.map((it) => (
                    <MegaLink key={it.title} item={it} />
                  ))}
                </div>
              </div>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}
        {[
          { to: '/console', label: 'Console' },
          { to: '/docs', label: 'Docs' },
        ].map((n) => (
          <NavigationMenu.Item key={n.to}>
            <NavigationMenu.Link asChild>
              <NavLink to={n.to} className={cn(triggerCls, 'aria-[current=page]:text-fg')}>
                {n.label}
              </NavLink>
            </NavigationMenu.Link>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
      <div className="absolute top-full left-1/2 -translate-x-1/2 pt-3">
        <NavigationMenu.Viewport className="relative h-(--radix-navigation-menu-viewport-height) w-(--radix-navigation-menu-viewport-width) origin-top overflow-hidden rounded-2xl border border-line-strong bg-surface-raised shadow-xl transition-[width,height] duration-200 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.97]" />
      </div>
    </NavigationMenu.Root>
  )
}

function SearchButton() {
  const { open } = useCommandPalette()
  return (
    <button
      type="button"
      onClick={open}
      className="hidden h-9 items-center gap-2 rounded-full border border-line bg-surface-sunken/60 pr-1.5 pl-3 text-[13px] text-fg-subtle transition-colors outline-none hover:border-line-strong hover:text-fg-muted focus-visible:ring-[3px] focus-visible:ring-ring lg:inline-flex"
    >
      <Search className="size-3.5" />
      <span className="pr-6">
        Search<span className="sr-only"> (Command K)</span>
      </span>
      <span className="flex gap-0.5" aria-hidden>
        <Kbd className="h-[22px]">⌘</Kbd>
        <Kbd className="h-[22px]">K</Kbd>
      </span>
    </button>
  )
}

export function SiteHeader({ stage = false }: { stage?: boolean }) {
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const { open: openPalette } = useCommandPalette()
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 12))

  return (
    <header className={cn('z-40 w-full', stage ? 'fixed top-0' : 'sticky top-0')}>
      <motion.div
        initial={false}
        animate={{ paddingTop: scrolled ? 10 : 16 }}
        transition={{ type: 'spring', stiffness: 400, damping: 40 }}
        className="px-3 sm:px-5"
      >
        <div
          className={cn(
            'mx-auto flex h-[58px] max-w-6xl items-center gap-4 rounded-full border px-2.5 pl-4 transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300',
            scrolled || !stage
              ? 'glass border-line shadow-lg shadow-black/5'
              : 'border-transparent bg-transparent',
          )}
        >
          <Link
            to="/"
            className="shrink-0 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            aria-label="Frontline home"
          >
            <Logo />
          </Link>
          <div className="flex flex-1 justify-center">
            <DesktopNav />
          </div>
          <div className="flex items-center gap-1.5">
            <SearchButton />
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-full lg:hidden"
              aria-label="Search"
              onClick={openPalette}
            >
              <Search />
            </Button>
            <NetworkBadge />
            <ThemeMenu />
            {stage ? (
              <Button asChild size="sm" className="hidden rounded-full px-4 sm:inline-flex">
                <Link to="/console">
                  Launch app <ArrowRight />
                </Link>
              </Button>
            ) : (
              <WalletButton className="hidden rounded-full sm:inline-flex" />
            )}
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full md:hidden"
                  aria-label="Open menu"
                >
                  <MenuIcon />
                </Button>
              </DialogTrigger>
              <SheetContent title="Menu" className="max-w-xs">
                <nav aria-label="Mobile" className="grid gap-1 p-3">
                  {[{ to: '/', label: 'Home' }, ...NAV].map((n) => (
                    <NavLink
                      key={n.to}
                      to={n.to}
                      end
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'rounded-lg px-3 py-2.5 text-[15px] font-medium',
                          isActive ? 'bg-bg-subtle text-fg' : 'text-fg-muted',
                        )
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
        </div>
      </motion.div>
    </header>
  )
}

function FooterCol({ title, links }: { title: string; links: ([string, string] | [string, string, ReactNode])[] }) {
  return (
    <div>
      <h4 className="mb-4 text-[12px] font-medium tracking-wide text-fg-subtle uppercase">{title}</h4>
      <ul className="space-y-2.5">
        {links.map(([href, label, mark]) => (
          <li key={href + label}>
            {href.startsWith('http') ? (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-1.5 text-[14px] text-fg-muted transition-colors hover:text-fg"
              >
                {mark && (
                  <span className="flex w-4 justify-center opacity-70 transition-opacity group-hover:opacity-100">{mark}</span>
                )}
                {label} <ArrowUpRight className="size-3 opacity-60" />
              </a>
            ) : (
              <Link to={href} className="text-[14px] text-fg-muted transition-colors hover:text-fg">
                {label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SiteFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className="relative mt-auto overflow-hidden border-t border-line bg-bg-subtle/40">
      {children}
      <Container className="grid gap-12 pt-16 pb-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="space-y-5">
          <Logo />
          <p className="max-w-xs text-[14px] leading-relaxed text-fg-muted">
            Frontend releases approved by an on-chain circuit, and checked in the wallet before anyone signs.
            Built on TapeOut and X Layer DeWEB.
          </p>
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[12.5px] text-fg-muted">
            <span className="relative flex size-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-ok opacity-60" />
              <span className="relative size-2 rounded-full bg-ok" />
            </span>
            Verified against real TapeOut contracts
          </div>
        </div>
        <FooterCol
          title="Product"
          links={[
            ['/check', 'Check a site'],
            ['/designer', 'Policy designer'],
            ['/console', 'Console'],
            ['/docs#extension', 'Browser extension'],
          ]}
        />
        <FooterCol
          title="Developers"
          links={[
            ['/docs', 'Documentation'],
            ['/docs#cli', 'CLI'],
            ['/docs#wallets', 'Wallet integration'],
            [REPO, 'GitHub'],
          ]}
        />
        <FooterCol
          title="Ecosystem"
          links={[
            ['https://github.com/TapeOutProtocol/TAPs', 'TapeOut TAPs', <TapeOutMark key="t" className="h-3 w-auto" />],
            ['https://github.com/TapeOutProtocol/TapeKit', 'TapeKit', <TapeOutMark key="k" className="h-3 w-auto" />],
            ['https://web3.okx.com/xlayer', 'X Layer', <XLayerMark key="x" className="h-3 w-auto" />],
            ['https://web3.okx.com/xlayer/docs/developer/build-on-xlayer/about-xlayer', 'X Layer docs', <OkxMark key="o" className="size-3" />],
          ]}
        />
      </Container>
      <Container className="flex flex-col gap-3 border-t border-line py-6 text-[12.5px] text-fg-subtle sm:flex-row sm:items-center sm:justify-between">
        <p>© 2026 Frontline · MIT licensed · Published to X Layer DeWEB, approved by its own circuit.</p>
        <a
          href={REPO}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-fg"
        >
          <GitHubIcon className="size-3.5" /> successaje/frontline
        </a>
      </Container>
      {/* oversized wordmark, cropped by the page edge */}
      <div
        aria-hidden
        className="pointer-events-none relative h-[clamp(70px,15vw,200px)] overflow-hidden select-none"
      >
        <div className="text-gradient absolute inset-x-0 -bottom-[0.32em] flex items-end justify-center gap-[0.08em] text-[clamp(110px,23vw,320px)] leading-none font-semibold tracking-[-0.06em] opacity-[0.12]">
          <LogoMark className="size-[0.72em] opacity-80 grayscale" title="" />
          Frontline
        </div>
      </div>
    </footer>
  )
}
