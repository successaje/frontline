import { compilePolicy, describe } from '@core/policy.mjs'
import { bytesToHex } from '@core/netlist.mjs'
import { Download, FileCode2, RotateCcw, Share2, Terminal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/ui/identity'
import { Reveal } from '@/components/ui/motion'
import { Segmented, Switch, Tooltip } from '@/components/ui/overlays'
import { Card, CardBody, CardHeader, Container, Label } from '@/components/ui/primitives'
import { NumberStepper } from '@/components/ui/stepper'
import { CircuitDiagram } from '@/features/circuit/circuit-diagram'
import { InputSwitches, RuleSummary, TruthTable, defaultSignerNames, inputLabels, useReport } from '@/features/circuit/circuit-panels'
import { toCircuit } from '@/lib/circuit'
import { formatBytes } from '@/lib/format'

const PRESETS = [
  { value: '2-3', label: '2 of 3', n: 3, k: 2 },
  { value: '3-5', label: '3 of 5', n: 5, k: 3 },
  { value: '2-2', label: '2 of 2', n: 2, k: 2 },
  { value: '4-7', label: '4 of 7', n: 7, k: 4 },
] as const

const clampInt = (v: string | null, min: number, max: number, d: number) => {
  const n = Number(v)
  return Number.isInteger(n) && n >= min && n <= max ? n : d
}

export default function DesignerPage() {
  const [params, setParams] = useSearchParams()
  const n = clampInt(params.get('signers'), 1, 8, 3)
  const k = clampInt(params.get('threshold'), 1, n, Math.min(2, n))
  const fast = params.get('fast') !== '0'
  const update = (next: { n?: number; k?: number; fast?: boolean }) => {
    const nn = next.n ?? n
    const kk = Math.min(next.k ?? k, nn)
    setParams({ signers: String(nn), threshold: String(kk), fast: (next.fast ?? fast) ? '1' : '0' }, { replace: true })
  }

  const compiled = useMemo(() => compilePolicy({ signers: n, threshold: k, unanimousSkipsDelay: fast }), [n, k, fast])
  const circuit = useMemo(() => toCircuit(compiled.netlist, compiled.nIn), [compiled])
  const report = useReport(circuit)
  const labels = useMemo(() => inputLabels(defaultSignerNames(n)), [n])

  // a fresh scenario whenever the shape changes: the first k signers approve, delay passed
  const passing = () => [...Array.from({ length: n }, (_, i) => (i < k ? 1 : 0)), 1, 0]
  const shape = `${n}:${k}`
  const [scenario, setScenario] = useState(() => ({ shape, inputs: passing() }))
  const inputs = scenario.shape === shape ? scenario.inputs : passing()
  const setInputs = (v: number[] | ((prev: number[]) => number[])) =>
    setScenario({ shape, inputs: typeof v === 'function' ? v(inputs) : v })
  const toggle = (i: number) => setInputs((v) => v.map((b, j) => (j === i ? 1 - b : b)))

  const hex = bytesToHex(compiled.netlist)
  const policyJson = JSON.stringify(
    { spec: compiled.spec, netlist: hex, nIn: compiled.nIn, nOut: compiled.nOut, gates: compiled.gates, summary: describe(report) },
    null,
    2,
  )
  const download = () => {
    const url = URL.createObjectURL(new Blob([policyJson + '\n'], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `policy-${k}of${n}${fast ? '' : '-nofast'}.json` })
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Policy downloaded', { description: 'Pass it to Deploy.s.sol as POLICY.' })
  }
  const preset = PRESETS.find((p) => p.n === n && p.k === k)?.value ?? 'custom'
  const cli = `frontline policy --signers ${n} --threshold ${k}${fast ? '' : ' --no-fast-path'} --out policy.json`

  return (
    <>
      <title>Policy designer · Frontline</title>
      <PageHeader
        eyebrow="Policy designer"
        title="Design the rule that guards your releases"
        description="Choose who must approve a frontend release. Frontline compiles the rule into a TapeOut NAND circuit, checks it on every possible input, and shows you exactly what it allows."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard.writeText(location.href)
              toast.success('Link copied', { description: 'Anyone with the link sees this exact policy.' })
            }}
          >
            <Share2 /> Share
          </Button>
        }
      />
      <Container className="grid gap-6 py-10 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* controls */}
        <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Reveal>
            <Card>
              <CardHeader title="Rule" description="Signers approve; a guardian can always veto." />
              <CardBody className="space-y-5">
                <div className="space-y-2">
                  <Label>Presets</Label>
                  <Segmented
                    label="Presets"
                    size="sm"
                    value={preset}
                    onChange={(v) => {
                      const p = PRESETS.find((x) => x.value === v)
                      if (p) update({ n: p.n, k: p.k })
                    }}
                    options={[...PRESETS.map((p) => ({ value: p.value, label: p.label })), ...(preset === 'custom' ? [{ value: 'custom', label: 'Custom' }] : [])]}
                    className="flex w-full [&>button]:flex-1"
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label>Signers</Label>
                    <p className="text-xs text-fg-subtle">Team keys, up to 8 here</p>
                  </div>
                  <NumberStepper label="signers" value={n} min={1} max={8} onChange={(v) => update({ n: v })} />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label>Approvals needed</Label>
                    <p className="text-xs text-fg-subtle">After the delay passes</p>
                  </div>
                  <NumberStepper label="approvals needed" value={k} min={1} max={n} onChange={(v) => update({ k: v })} />
                </div>
                <label className="flex cursor-pointer items-start justify-between gap-4">
                  <span>
                    <span className="block text-[13px] font-medium">Unanimous skips the delay</span>
                    <span className="block text-xs text-fg-subtle">All {n} signers together can ship an emergency fix at once</span>
                  </span>
                  <Switch checked={fast} onCheckedChange={(v) => update({ fast: v })} aria-label="Unanimous approval skips the delay" />
                </label>
              </CardBody>
            </Card>
          </Reveal>

          <Reveal delay={0.05}>
            <Card>
              <CardHeader title="Circuit" description="What gets taped out on X Layer." />
              <CardBody className="space-y-4">
                <dl className="grid grid-cols-3 gap-3 text-center">
                  {[
                    ['Gates', compiled.gates],
                    ['Inputs', compiled.nIn],
                    ['Size', formatBytes(compiled.netlist.length)],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-lg border border-line bg-surface-sunken px-2 py-3">
                      <dt className="text-[11px] text-fg-subtle">{l}</dt>
                      <dd className="mt-0.5 font-mono text-[15px] font-medium tabular">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-sunken py-1 pr-1 pl-3">
                  <FileCode2 className="size-4 shrink-0 text-fg-subtle" />
                  <code className="min-w-0 flex-1 truncate text-[12px] text-fg-muted">{hex}</code>
                  <CopyButton value={hex} label="Copy netlist bytes" />
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-sunken py-1 pr-1 pl-3">
                  <Terminal className="size-4 shrink-0 text-fg-subtle" />
                  <code className="min-w-0 flex-1 truncate text-[12px] text-fg-muted">{cli}</code>
                  <CopyButton value={cli} label="Copy CLI command" />
                </div>
                <Button variant="secondary" className="w-full" onClick={download}>
                  <Download /> Download policy JSON
                </Button>
              </CardBody>
            </Card>
          </Reveal>
        </div>

        {/* results */}
        <div className="min-w-0 space-y-6">
          <Reveal>
            <Card>
              <CardHeader
                title="What this circuit allows"
                description="Derived from the circuit's full truth table, not from the settings on the left."
              />
              <CardBody>
                <RuleSummary report={report} />
              </CardBody>
            </Card>
          </Reveal>

          <Reveal delay={0.05}>
            <Card className="overflow-hidden">
              <CardHeader
                title="Simulator"
                description="Flip an input and watch the signal travel through the gates."
                action={
                  <Tooltip content="Reset to a passing scenario">
                    <Button variant="ghost" size="icon-sm" aria-label="Reset inputs" onClick={() => setInputs(passing())}>
                      <RotateCcw />
                    </Button>
                  </Tooltip>
                }
              />
              <CardBody className="space-y-5">
                <InputSwitches labels={labels} inputs={inputs} onToggle={toggle} />
                <div className="rounded-xl border border-line bg-bg-subtle bg-grid px-2 py-4">
                  <CircuitDiagram circuit={circuit} inputs={inputs} labels={labels} onToggle={toggle} />
                </div>
              </CardBody>
            </Card>
          </Reveal>

          <Reveal delay={0.05}>
            <Card>
              <CardHeader
                title="Truth table"
                description={`All ${1 << compiled.nIn} combinations. Select a row to load it into the simulator.`}
              />
              <CardBody>
                <TruthTable circuit={circuit} labels={labels} inputs={inputs} onSelect={setInputs} />
              </CardBody>
            </Card>
          </Reveal>
        </div>
      </Container>
    </>
  )
}
