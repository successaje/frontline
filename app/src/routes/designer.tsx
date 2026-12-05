import { bytesToHex } from '@core/netlist.mjs'
import { compilePolicy, describe } from '@core/policy.mjs'
import {
  Check,
  ChevronDown,
  Download,
  FileCode2,
  Hand,
  Keyboard,
  Map as MapIcon,
  MousePointer2,
  PanelRight,
  Play,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Square,
  Table2,
  Terminal,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { LogoMark } from '@/components/brand/logo'
import { useCommandPalette } from '@/components/layout/command-palette'
import { ThemeMenu } from '@/components/layout/site-shell'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  SheetContent,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
} from '@/components/ui/overlays'
import { Kbd } from '@/components/ui/primitives'
import { TruthTable, defaultSignerNames, inputLabels, useReport } from '@/features/circuit/circuit-panels'
import { DesignerCanvas, type Tool } from '@/features/designer/canvas'
import { LAMP, buildScene, downstream, sceneBounds, upstream, type Offsets } from '@/features/designer/model'
import { Inspector, LayersPanel, RulePanel } from '@/features/designer/panels'
import { useViewport } from '@/features/designer/viewport'
import { bitsOf, indexOf, signals, toCircuit } from '@/lib/circuit'
import { cn } from '@/lib/utils'

const NO_OFFSETS: Offsets = {}

const clampInt = (v: string | null, min: number, max: number, d: number) => {
  const n = Number(v)
  return Number.isInteger(n) && n >= min && n <= max ? n : d
}

const editable = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) ||
    !!t.closest('[role=dialog],[role=menu]'))

const SHORTCUTS: [string, string[]][] = [
  ['Move and select', ['V']],
  ['Hand (pan)', ['H']],
  ['Pan while held', ['Space']],
  ['Zoom in / out', ['+', '−']],
  ['Zoom to fit', ['⇧', '1']],
  ['Zoom to 100%', ['⇧', '0']],
  ['Flip input 1 to 10', ['1', '…', '0']],
  ['Run every case', ['R']],
  ['Truth table', ['T']],
  ['Minimap', ['M']],
  ['Deselect, stop', ['Esc']],
  ['Command menu', ['⌘', 'K']],
  ['This list', ['?']],
]

export default function DesignerPage() {
  const [params, setParams] = useSearchParams()
  const n = clampInt(params.get('signers'), 1, 8, 3)
  const k = clampInt(params.get('threshold'), 1, n, Math.min(2, n))
  const fast = params.get('fast') !== '0'
  const update = useCallback(
    (next: { n?: number; k?: number; fast?: boolean }) => {
      const nn = next.n ?? n
      const kk = Math.min(next.k ?? k, nn)
      setParams(
        { signers: String(nn), threshold: String(kk), fast: (next.fast ?? fast) ? '1' : '0' },
        { replace: true },
      )
    },
    [n, k, fast, setParams],
  )

  const [names, setNames] = useState(() => defaultSignerNames(8))
  const compiled = useMemo(
    () => compilePolicy({ signers: n, threshold: k, unanimousSkipsDelay: fast }),
    [n, k, fast],
  )
  const circuit = useMemo(() => toCircuit(compiled.netlist, compiled.nIn), [compiled])
  const report = useReport(circuit)
  const labels = useMemo(
    () => inputLabels(names.slice(0, n).map((s, i) => s.trim() || `Signer ${i + 1}`)),
    [names, n],
  )
  const shape = `${n}:${k}:${fast}`

  // scenario: a passing one whenever the shape changes
  const passing = useCallback(() => [...Array.from({ length: n }, (_, i) => (i < k ? 1 : 0)), 1, 0], [n, k])
  const [scenario, setScenario] = useState(() => ({ shape, inputs: passing() }))
  const inputs = scenario.shape === shape ? scenario.inputs : passing()
  const setInputs = useCallback((bits: number[]) => setScenario({ shape, inputs: bits }), [shape])
  const toggle = useCallback(
    (i: number) =>
      setScenario((s) => ({
        shape,
        inputs: (s.shape === shape ? s.inputs : passing()).map((b, j) => (j === i ? 1 - b : b)),
      })),
    [shape, passing],
  )
  const sig = useMemo(() => signals(circuit, inputs), [circuit, inputs])

  // canvas state
  const [offsetsState, setOffsetsState] = useState<{ shape: string; o: Offsets }>({ shape, o: {} })
  const offsets = offsetsState.shape === shape ? offsetsState.o : NO_OFFSETS
  const setOffsets = useCallback(
    (fn: (o: Offsets) => Offsets) => setOffsetsState((s) => ({ shape, o: fn(s.shape === shape ? s.o : {}) })),
    [shape],
  )
  const scene = useMemo(() => buildScene(circuit, labels, offsets), [circuit, labels, offsets])
  const [sel, setSel] = useState<{ shape: string; id: number | null }>({ shape, id: null })
  const selected = sel.shape === shape && sel.id !== null && scene.nodes.has(sel.id) ? sel.id : null
  const select = useCallback((id: number | null) => setSel({ shape, id }), [shape])
  const [hovered, setHovered] = useState<number | null>(null)
  const focus = useMemo(() => {
    if (selected === null || selected === LAMP) return null
    return new Set([...upstream(scene, selected), ...downstream(scene, selected)])
  }, [scene, selected])

  const [tool, setTool] = useState<Tool>('move')
  const [space, setSpace] = useState(false)
  const [showMinimap, setShowMinimap] = useState(true)
  const [showTable, setShowTable] = useState(false)
  const [showKeys, setShowKeys] = useState(false)
  const [leftTab, setLeftTab] = useState('rule')
  const [sheet, setSheet] = useState<'left' | 'right' | null>(null)
  const { open: openPalette } = useCommandPalette()

  const canvasRef = useRef<HTMLDivElement>(null)
  const vp = useViewport(canvasRef)
  const fitAll = useCallback(
    (smooth = true) => vp.fit(sceneBounds(scene), { smooth, bottom: 64 }),
    [vp, scene],
  )

  // frame the circuit on first paint and whenever its shape changes
  const framed = useRef<string | null>(null)
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const tryFit = () => {
      if (framed.current === shape || !el.clientWidth) return
      fitAll(framed.current !== null)
      framed.current = shape
    }
    tryFit()
    const ro = new ResizeObserver(tryFit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [shape, fitAll])

  // run every case, fast enough to finish in a few seconds
  const rows = 1 << compiled.nIn
  const [run, setRun] = useState<{ shape: string; i: number } | null>(null)
  const running = run !== null && run.shape === shape
  useEffect(() => {
    if (!running) return
    const per = Math.max(28, Math.min(220, 5200 / rows))
    const t = setTimeout(
      () => {
        setInputs(bitsOf(run.i, compiled.nIn))
        setRun(run.i + 1 < rows ? { shape, i: run.i + 1 } : null)
      },
      run.i === 0 ? 0 : per,
    )
    return () => clearTimeout(t)
  }, [running, run, rows, compiled.nIn, setInputs, shape])
  const toggleRun = useCallback(
    () => setRun((r) => (r && r.shape === shape ? null : { shape, i: 0 })),
    [shape],
  )

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (editable(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Space') {
        if (e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        setSpace(true)
        return
      }
      if (e.shiftKey && e.code === 'Digit1') return void (e.preventDefault(), fitAll())
      if (e.shiftKey && e.code === 'Digit0') return void (e.preventDefault(), vp.zoomTo(1))
      const digit = /^Digit(\d)$/.exec(e.code)?.[1]
      if (digit && !e.shiftKey) {
        const i = digit === '0' ? 9 : Number(digit) - 1
        if (i < compiled.nIn) toggle(i)
        return
      }
      switch (e.key) {
        case 'v':
          return setTool('move')
        case 'h':
          return setTool('hand')
        case '=':
        case '+':
          return vp.zoomBy(1.25)
        case '-':
        case '_':
          return vp.zoomBy(0.8)
        case 't':
          return setShowTable((v) => !v)
        case 'm':
          return setShowMinimap((v) => !v)
        case 'r':
          return toggleRun()
        case '?':
          return setShowKeys(true)
        case 'Escape':
          setRun(null)
          return select(null)
      }
    }
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpace(false)
    const blur = () => setSpace(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [fitAll, vp, compiled.nIn, toggle, toggleRun, select])

  // export
  const hex = bytesToHex(compiled.netlist)
  const cli = `frontline policy --signers ${n} --threshold ${k}${fast ? '' : ' --no-fast-path'} --out policy.json`
  const download = () => {
    const json = JSON.stringify(
      {
        spec: compiled.spec,
        netlist: hex,
        nIn: compiled.nIn,
        nOut: compiled.nOut,
        gates: compiled.gates,
        summary: describe(report),
      },
      null,
      2,
    )
    const url = URL.createObjectURL(new Blob([json + '\n'], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: `policy-${k}of${n}${fast ? '' : '-nofast'}.json`,
    })
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Policy downloaded', { description: 'Pass it to Deploy.s.sol as POLICY.' })
  }
  const copy = (text: string, what: string) => {
    void navigator.clipboard.writeText(text)
    toast.success(`${what} copied`)
  }
  const share = () => {
    void navigator.clipboard.writeText(location.href)
    toast.success('Link copied', { description: 'Anyone with the link opens this exact policy.' })
  }

  const selectAndShow = useCallback(
    (id: number) => {
      select(id)
      const node = scene.nodes.get(id)
      if (node) vp.centerOn(node)
      setSheet(null)
    },
    [select, scene, vp],
  )

  const stats = {
    gates: compiled.gates,
    inputs: compiled.nIn,
    depth: scene.layers - 1,
    bytes: compiled.netlist.length,
  }
  const moved = Object.keys(offsets).length > 0
  const out = sig[scene.output]!

  const leftPanel = (
    <Tabs value={leftTab} onValueChange={setLeftTab} className="flex min-h-0 flex-1 flex-col">
      <TabsList className="shrink-0 px-2">
        <TabsTrigger value="rule">Rule</TabsTrigger>
        <TabsTrigger value="layers">Layers</TabsTrigger>
      </TabsList>
      <TabsContent value="rule" className="min-h-0 flex-1 overflow-y-auto outline-none">
        <RulePanel
          n={n}
          k={k}
          fast={fast}
          names={names}
          onChange={update}
          onRename={(i, v) => setNames((s) => s.map((x, j) => (j === i ? v : x)))}
        />
      </TabsContent>
      <TabsContent value="layers" className="min-h-0 flex-1 overflow-y-auto outline-none">
        <LayersPanel
          scene={scene}
          sig={sig}
          n={n}
          selected={selected}
          onSelect={selectAndShow}
          onHover={setHovered}
        />
      </TabsContent>
    </Tabs>
  )
  const rightPanel = (
    <Inspector
      scene={scene}
      sig={sig}
      n={n}
      selected={selected}
      onSelect={selectAndShow}
      onToggleInput={toggle}
      report={report}
      stats={stats}
      hex={hex}
      cli={cli}
      onDownload={download}
    />
  )

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <title>Policy designer · Frontline</title>

      {/* ---------------------------------------------------------------- top bar */}
      <header className="relative z-20 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-2">
        <Tooltip content="Frontline home" side="bottom">
          <Link
            to="/"
            className="flex size-8 items-center justify-center rounded-md outline-none hover:bg-bg-subtle focus-visible:ring-[3px] focus-visible:ring-ring"
            aria-label="Frontline home"
          >
            <LogoMark className="size-6" title="" />
          </Link>
        </Tooltip>
        <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
          <span className="hidden text-fg-subtle sm:inline">Designer</span>
          <span className="hidden text-fg-subtle sm:inline">/</span>
          <h1 className="truncate font-semibold max-sm:sr-only">Release policy</h1>
          <span className="shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap text-brand">
            {k} of {n}
          </span>
        </div>

        {/* tools */}
        <div
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 rounded-lg border border-line bg-bg-subtle p-0.5 md:flex"
          role="toolbar"
          aria-label="Tools"
        >
          <ToolButton
            label="Move"
            keys={['V']}
            active={tool === 'move' && !space}
            onClick={() => setTool('move')}
          >
            <MousePointer2 />
          </ToolButton>
          <ToolButton
            label="Hand"
            keys={['H']}
            active={tool === 'hand' || space}
            onClick={() => setTool('hand')}
          >
            <Hand />
          </ToolButton>
          <span className="mx-1 h-5 w-px bg-line" />
          <ToolButton
            label={running ? 'Stop' : 'Run every case'}
            keys={['R']}
            active={running}
            onClick={toggleRun}
          >
            {running ? <Square className="fill-current" /> : <Play />}
          </ToolButton>
          <ToolButton
            label="Truth table"
            keys={['T']}
            active={showTable}
            onClick={() => setShowTable((v) => !v)}
          >
            <Table2 />
          </ToolButton>
          <ToolButton
            label="Minimap"
            keys={['M']}
            active={showMinimap}
            onClick={() => setShowMinimap((v) => !v)}
          >
            <MapIcon />
          </ToolButton>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            aria-label="Rule and layers"
            onClick={() => setSheet('left')}
          >
            <SlidersHorizontal />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            aria-label="Inspector"
            onClick={() => setSheet('right')}
          >
            <PanelRight />
          </Button>
          <Tooltip content="Search and commands" side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Search and commands"
              onClick={openPalette}
              className="hidden sm:inline-flex"
            >
              <Search />
            </Button>
          </Tooltip>
          <Tooltip content="Keyboard shortcuts" side="bottom">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Keyboard shortcuts"
              onClick={() => setShowKeys(true)}
              className="hidden sm:inline-flex"
            >
              <Keyboard />
            </Button>
          </Tooltip>
          <ThemeMenu />
          <Menu>
            <MenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="tabular w-[74px] justify-between px-2 font-mono text-[12px]"
                aria-label={`Zoom, ${Math.round(vp.view.k * 100)}%`}
              >
                {Math.round(vp.view.k * 100)}% <ChevronDown className="size-3.5" />
              </Button>
            </MenuTrigger>
            <MenuContent className="min-w-52">
              <MenuItem onSelect={() => vp.zoomBy(1.25)}>
                Zoom in <Shortcut keys={['+']} />
              </MenuItem>
              <MenuItem onSelect={() => vp.zoomBy(0.8)}>
                Zoom out <Shortcut keys={['−']} />
              </MenuItem>
              <MenuItem onSelect={() => fitAll()}>
                Zoom to fit <Shortcut keys={['⇧', '1']} />
              </MenuItem>
              <MenuItem onSelect={() => vp.zoomTo(1)}>
                Zoom to 100% <Shortcut keys={['⇧', '0']} />
              </MenuItem>
              <MenuSeparator />
              <MenuItem onSelect={() => setShowMinimap((v) => !v)}>
                {showMinimap ? 'Hide minimap' : 'Show minimap'} <Shortcut keys={['M']} />
              </MenuItem>
              <MenuItem disabled={!moved} onSelect={() => setOffsets(() => ({}))}>
                Reset layout
              </MenuItem>
            </MenuContent>
          </Menu>
          <Button variant="ghost" size="sm" onClick={share} className="hidden sm:inline-flex">
            <Share2 /> Share
          </Button>
          <Menu>
            <MenuTrigger asChild>
              <Button size="sm">
                Export <ChevronDown className="size-3.5" />
              </Button>
            </MenuTrigger>
            <MenuContent className="min-w-60">
              <MenuLabel>
                Policy for {k} of {n}
              </MenuLabel>
              <MenuItem onSelect={download}>
                <Download /> Download policy JSON
              </MenuItem>
              <MenuItem onSelect={() => copy(hex, 'Netlist bytes')}>
                <FileCode2 /> Copy netlist bytes
              </MenuItem>
              <MenuItem onSelect={() => copy(cli, 'CLI command')}>
                <Terminal /> Copy CLI command
              </MenuItem>
              <MenuSeparator />
              <MenuItem onSelect={share}>
                <Share2 /> Copy link to this design
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* ---------------------------------------------------------------- left */}
        <aside
          className="hidden w-[272px] shrink-0 flex-col border-r border-line bg-surface lg:flex"
          aria-label="Rule and layers"
        >
          {leftPanel}
        </aside>

        {/* ---------------------------------------------------------------- canvas */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          <DesignerCanvas
            containerRef={canvasRef}
            view={vp.view}
            setView={vp.setView}
            scene={scene}
            sig={sig}
            tool={tool}
            panning={space}
            selected={selected}
            onSelect={select}
            hovered={hovered}
            onHover={setHovered}
            offsets={offsets}
            setOffsets={setOffsets}
            focus={focus}
            onToggleInput={toggle}
            frameTitle="Release policy"
            frameMeta={`${compiled.gates} NAND gates · ${compiled.nIn} inputs`}
            showMinimap={showMinimap}
          >
            {moved && (
              <button
                type="button"
                onClick={() => setOffsets(() => ({}))}
                className="absolute top-3 left-3 inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 text-[12px] text-fg-muted shadow-sm backdrop-blur transition-colors hover:text-fg"
              >
                <RotateCcw className="size-3.5" /> Layout edited · Reset
              </button>
            )}
            <SimBar
              labels={labels}
              n={n}
              inputs={inputs}
              out={out}
              onToggle={toggle}
              running={running}
              progress={running ? run!.i / rows : 0}
              onRun={toggleRun}
              onReset={() => {
                setRun(null)
                setInputs(passing())
              }}
            />
          </DesignerCanvas>

          {/* truth table drawer */}
          <AnimatePresence initial={false}>
            {showTable && (
              <motion.section
                initial={{ height: 0 }}
                animate={{ height: 300 }}
                exit={{ height: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 42 }}
                className="flex shrink-0 flex-col overflow-hidden border-t border-line bg-surface"
                aria-label="Truth table"
              >
                <div className="flex h-10 shrink-0 items-center gap-3 border-b border-line px-3">
                  <h2 className="text-[12.5px] font-semibold">Truth table</h2>
                  <span className="text-[12px] text-fg-subtle">
                    {rows} cases · {report.table.reduce((a, b) => a + b, 0)} approve · current row{' '}
                    {indexOf(inputs) + 1}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="ml-auto"
                    aria-label="Close truth table"
                    onClick={() => setShowTable(false)}
                  >
                    <X />
                  </Button>
                </div>
                <TruthTable
                  circuit={circuit}
                  labels={labels}
                  inputs={inputs}
                  onSelect={(bits) => {
                    setRun(null)
                    setInputs(bits)
                  }}
                  className="max-h-none min-h-0 flex-1 rounded-none border-0"
                />
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* ---------------------------------------------------------------- right */}
        <aside
          className="hidden w-[300px] shrink-0 flex-col overflow-y-auto border-l border-line bg-surface lg:flex"
          aria-label="Inspector"
        >
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-line px-4">
            <h2 className="text-[12.5px] font-semibold">{selected === null ? 'Policy' : 'Selection'}</h2>
            {selected !== null && (
              <Button variant="ghost" size="xs" onClick={() => select(null)}>
                Clear
              </Button>
            )}
          </div>
          {rightPanel}
        </aside>
      </div>

      {/* small screens: panels as sheets */}
      <Dialog open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)}>
        {sheet && (
          <SheetContent
            title={sheet === 'left' ? 'Rule and layers' : selected === null ? 'Policy' : 'Selection'}
            side={sheet === 'left' ? 'left' : 'right'}
            className="max-w-sm"
          >
            {sheet === 'left' ? <div className="flex h-full flex-col">{leftPanel}</div> : rightPanel}
          </SheetContent>
        )}
      </Dialog>

      <Dialog open={showKeys} onOpenChange={setShowKeys}>
        <DialogContent
          title="Keyboard shortcuts"
          description="The designer works like the design tools you know."
        >
          <ul className="divide-y divide-line text-[13px]">
            {SHORTCUTS.map(([label, keys]) => (
              <li key={label} className="flex items-center justify-between py-2">
                <span className="text-fg-muted">{label}</span>
                <Shortcut keys={keys} />
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Shortcut({ keys }: { keys: string[] }) {
  return (
    <span className="ml-auto flex items-center gap-0.5">
      {keys.map((k) => (
        <Kbd key={k}>{k}</Kbd>
      ))}
    </span>
  )
}

function ToolButton({
  label,
  keys,
  active,
  onClick,
  children,
}: {
  label: string
  keys: string[]
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip
      side="bottom"
      content={
        <span className="flex items-center gap-2">
          {label}
          <span className="opacity-60">{keys.join(' ')}</span>
        </span>
      }
    >
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        className={cn(
          'flex size-8 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4',
          active ? 'bg-brand text-brand-fg shadow-sm' : 'text-fg-muted hover:bg-surface hover:text-fg',
        )}
      >
        {children}
      </button>
    </Tooltip>
  )
}

/** Floating simulation bar: flip inputs, see the decision, run every case. */
function SimBar({
  labels,
  n,
  inputs,
  out,
  onToggle,
  running,
  progress,
  onRun,
  onReset,
}: {
  labels: string[]
  n: number
  inputs: number[]
  out: number
  onToggle: (i: number) => void
  running: boolean
  progress: number
  onRun: () => void
  onReset: () => void
}) {
  return (
    <div
      className="absolute inset-x-3 bottom-3 flex justify-center"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="glass relative flex max-w-full items-center gap-2 overflow-hidden rounded-2xl border border-line p-1.5 shadow-xl">
        {running && (
          <motion.span
            className="absolute inset-x-0 top-0 h-0.5 origin-left bg-brand"
            style={{ scaleX: progress }}
          />
        )}
        <div
          className="flex min-w-0 [scrollbar-width:none] items-center gap-1 overflow-x-auto"
          role="group"
          aria-label="Circuit inputs"
        >
          {labels.map((l, i) => {
            const on = inputs[i] === 1
            const tone = i === n + 1 ? 'bad' : i === n ? 'warn' : 'ok'
            return (
              <button
                key={i}
                type="button"
                aria-pressed={on}
                aria-label={i < n ? `${l} approves` : l}
                onClick={() => onToggle(i)}
                className={cn(
                  'group inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[12.5px] font-medium transition-[background-color,border-color,color] outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  on
                    ? tone === 'ok'
                      ? 'border-ok-line bg-ok-soft text-ok'
                      : tone === 'warn'
                        ? 'border-warn-line bg-warn-soft text-warn'
                        : 'border-bad-line bg-bad-soft text-bad'
                    : 'border-transparent text-fg-muted hover:bg-bg-subtle hover:text-fg',
                )}
              >
                <span
                  className={cn(
                    'flex size-3.5 items-center justify-center rounded-full border',
                    on ? 'border-current bg-current' : 'border-line-strong',
                  )}
                >
                  {on && <Check className="size-2.5 text-surface" strokeWidth={3.5} />}
                </span>
                {i < n ? l : i === n ? 'Delay' : 'Veto'}
                <span className="hidden font-mono text-[10px] text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100 lg:inline">
                  {(i + 1) % 10}
                </span>
              </button>
            )
          })}
        </div>
        <span className="h-6 w-px shrink-0 bg-line" />
        <div
          className={cn(
            'flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold transition-colors',
            out ? 'bg-ok text-fg-inverse' : 'bg-bg-subtle text-fg-muted',
          )}
          aria-live="polite"
        >
          {out ? <Check className="size-3.5" strokeWidth={3} /> : <X className="size-3.5" />}
          {out ? 'Approved' : 'Blocked'}
        </div>
        <Tooltip content={running ? 'Stop' : 'Run every case'}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={running ? 'Stop' : 'Run every case'}
            onClick={onRun}
            className="shrink-0 rounded-xl"
          >
            {running ? <Square className="fill-current" /> : <Play />}
          </Button>
        </Tooltip>
        <Tooltip content="Reset to a passing scenario">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reset inputs"
            onClick={onReset}
            className="shrink-0 rounded-xl"
          >
            <RotateCcw />
          </Button>
        </Tooltip>
      </div>
    </div>
  )
}
