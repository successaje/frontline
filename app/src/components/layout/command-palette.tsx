import { parseName } from '@core/config.mjs'
import { Command } from 'cmdk'
import { ArrowRight, BookOpen, Copy, FileStack, Globe, LayoutDashboard, Monitor, Moon, Search, ShieldCheck, Sun, Workflow } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { DEPLOYMENT, NETWORK, PINS } from '@/config/network'
import { useTheme } from '@/lib/theme'
import { Kbd } from '@/components/ui/primitives'

const Ctx = createContext<{ open: () => void }>({ open: () => {} })
export const useCommandPalette = () => useContext(Ctx)

const DOCS = [
  ['how', 'How it works'],
  ['setup', 'Set up a gate'],
  ['releases', 'Publish a release'],
  ['cli', 'CLI reference'],
  ['wallets', 'Wallet integration'],
  ['security', 'Security model'],
] as const

function Item({ onSelect, icon, children, hint }: { onSelect: () => void; icon: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="group flex cursor-default items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] text-fg-muted outline-none select-none data-[selected=true]:bg-bg-subtle data-[selected=true]:text-fg [&_svg]:size-4 [&_svg]:shrink-0"
    >
      <span className="text-fg-subtle group-data-[selected=true]:text-brand">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="text-[12px] text-fg-subtle">{hint}</span>}
      <ArrowRight className="opacity-0 transition-opacity group-data-[selected=true]:opacity-60" />
    </Command.Item>
  )
}

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const { setPreference } = useTheme()

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const go = useCallback(
    (to: string) => {
      setOpen(false)
      setQ('')
      navigate(to)
    },
    [navigate],
  )

  const gates = useMemo(() => {
    const m = new Map<string, string>()
    if (DEPLOYMENT) m.set(DEPLOYMENT.name, 'Your deployment')
    for (const p of PINS) m.set(p.name, p.label ?? p.origin)
    return [...m.entries()]
  }, [])
  const looksCheckable = q.trim().length > 2 && (parseName(q, NETWORK) || /\.[a-z]{2,}|localhost/i.test(q))
  const ctx = useMemo(() => ({ open: () => setOpen(true) }), [])

  return (
    <Ctx value={ctx}>
      {children}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[oklch(0.1_0.01_268/0.55)] backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
          <DialogPrimitive.Content
            className="fixed top-[14vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-line-strong bg-surface-raised shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.98] data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 duration-200"
            aria-describedby={undefined}
          >
            <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
            <Command label="Command palette" loop className="flex flex-col">
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Search className="size-[18px] shrink-0 text-fg-subtle" />
                <Command.Input
                  value={q}
                  onValueChange={setQ}
                  placeholder="Search pages, gates, docs, or check a site…"
                  className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-subtle"
                />
                <Kbd>esc</Kbd>
              </div>
              <Command.List className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
                <Command.Empty className="px-3 py-10 text-center text-[14px] text-fg-muted">Nothing matches “{q}”.</Command.Empty>
                {looksCheckable && (
                  <Command.Group heading="Check" className="px-1 pb-2 text-[11px] font-medium text-fg-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1.5">
                    <Item onSelect={() => go(`/check/${encodeURIComponent(q.trim())}`)} icon={<ShieldCheck />} hint="Verify">
                      Check <span className="font-mono text-fg">{q.trim()}</span>
                    </Item>
                  </Command.Group>
                )}
                <Command.Group heading="Go to" className="px-1 pb-2 text-[11px] font-medium text-fg-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1.5">
                  <Item onSelect={() => go('/')} icon={<Globe />}>Home</Item>
                  <Item onSelect={() => go('/check')} icon={<ShieldCheck />}>Check a site</Item>
                  <Item onSelect={() => go('/designer')} icon={<Workflow />}>Policy designer</Item>
                  <Item onSelect={() => go('/console')} icon={<LayoutDashboard />}>Console</Item>
                  <Item onSelect={() => go('/docs')} icon={<BookOpen />}>Documentation</Item>
                </Command.Group>
                {gates.length > 0 && (
                  <Command.Group heading="Gates" className="px-1 pb-2 text-[11px] font-medium text-fg-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1.5">
                    {gates.map(([name, label]) => (
                      <Item key={name} onSelect={() => go(`/console/${name}`)} icon={<FileStack />} hint={<span className="font-mono">{name}</span>}>
                        {label}
                      </Item>
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading="Docs" className="px-1 pb-2 text-[11px] font-medium text-fg-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1.5">
                  {DOCS.map(([id, label]) => (
                    <Item key={id} onSelect={() => go(`/docs#${id}`)} icon={<BookOpen />}>
                      {label}
                    </Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Preferences" className="px-1 pb-1 text-[11px] font-medium text-fg-subtle [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1.5">
                  <Item onSelect={() => (setPreference('dark'), setOpen(false))} icon={<Moon />}>Dark theme</Item>
                  <Item onSelect={() => (setPreference('light'), setOpen(false))} icon={<Sun />}>Light theme</Item>
                  <Item onSelect={() => (setPreference('system'), setOpen(false))} icon={<Monitor />}>System theme</Item>
                  <Item
                    onSelect={() => {
                      void navigator.clipboard.writeText(location.href)
                      toast.success('Link copied')
                      setOpen(false)
                    }}
                    icon={<Copy />}
                  >
                    Copy link to this page
                  </Item>
                </Command.Group>
              </Command.List>
              <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[12px] text-fg-subtle">
                <span className="flex items-center gap-1.5">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> to move <Kbd>↵</Kbd> to open
                </span>
                <span className="flex items-center gap-1.5">
                  <Kbd>⌘</Kbd>
                  <Kbd>K</Kbd> anywhere
                </span>
              </div>
            </Command>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </Ctx>
  )
}
