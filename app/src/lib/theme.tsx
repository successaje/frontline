import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type ThemePreference = 'light' | 'dark' | 'system'
type Ctx = { preference: ThemePreference; resolved: 'light' | 'dark'; setPreference: (t: ThemePreference) => void }

const KEY = 'frontline:theme'
const ThemeContext = createContext<Ctx | null>(null)
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function apply(resolved: 'light' | 'dark') {
  const root = document.documentElement
  // suppress transitions for the instant of the switch so every surface changes together
  const style = document.createElement('style')
  style.textContent = '*,*::before,*::after{transition:none!important}'
  document.head.appendChild(style)
  root.classList.toggle('dark', resolved === 'dark')
  void getComputedStyle(root).color
  requestAnimationFrame(() => style.remove())
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>(
    () => (localStorage.getItem(KEY) as ThemePreference | null) ?? 'system',
  )
  const [system, setSystem] = useState<'light' | 'dark'>(() => (media().matches ? 'dark' : 'light'))

  useEffect(() => {
    const m = media()
    const on = () => setSystem(m.matches ? 'dark' : 'light')
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])

  const resolved = preference === 'system' ? system : preference
  useEffect(() => apply(resolved), [resolved])

  const setPreference = useCallback((t: ThemePreference) => {
    if (t === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, t)
    setPref(t)
  }, [])

  const value = useMemo(() => ({ preference, resolved, setPreference }), [preference, resolved, setPreference])
  return <ThemeContext value={value}>{children}</ThemeContext>
}

export function useTheme() {
  const c = useContext(ThemeContext)
  if (!c) throw new Error('useTheme outside ThemeProvider')
  return c
}
