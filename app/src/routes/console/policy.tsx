import { Check, Cpu, Play, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { bytesToHex, type Hex } from 'viem'
import { usePublicClient } from 'wagmi'
import { Button } from '@/components/ui/button'
import { Address, CopyButton } from '@/components/ui/identity'
import { Reveal } from '@/components/ui/motion'
import { Badge, Card, CardBody, CardHeader, Progress, Skeleton } from '@/components/ui/primitives'
import { circuitsAbi } from '@/config/abi'
import { EXPLORER } from '@/config/network'
import { CircuitDiagram } from '@/features/circuit/circuit-diagram'
import { InputSwitches, RuleSummary, TruthTable, inputLabels } from '@/features/circuit/circuit-panels'
import { signerName } from '@/features/gate/components'
import { usePolicy } from '@/features/gate/hooks'
import { bitsOf } from '@/lib/circuit'
import { pack } from '@core/netlist.mjs'
import { useConsole } from './layout'

/** Evaluate every input with the processor's own eval and compare with the local evaluation. */
function OnChainCheck({ cpu, id, table, nIn }: { cpu: `0x${string}`; id: bigint; table: Uint8Array; nIn: number }) {
  const pc = usePublicClient()
  const [state, setState] = useState<{ done: number; diffs: number; running: boolean } | null>(null)
  const total = 1 << nIn
  const run = async () => {
    if (!pc) return
    setState({ done: 0, diffs: 0, running: true })
    let diffs = 0
    const batch = 32
    for (let x = 0; x < total; x += batch) {
      const xs = Array.from({ length: Math.min(batch, total - x) }, (_, i) => x + i)
      const res = await pc.multicall({
        allowFailure: false,
        contracts: xs.map((v) => ({ address: cpu, abi: circuitsAbi, functionName: 'eval' as const, args: [id, bytesToHex(pack(bitsOf(v, nIn))) as Hex] as const })),
      })
      res.forEach((out, i) => {
        if ((parseInt(out.slice(2, 4) || '0', 16) & 1) !== table[xs[i]!]) diffs++
      })
      setState({ done: Math.min(total, x + batch), diffs, running: true })
    }
    setState({ done: total, diffs, running: false })
  }
  return (
    <div className="space-y-3">
      {state ? (
        <>
          <Progress value={(state.done / total) * 100} tone={!state.running && !state.diffs ? 'ok' : 'brand'} />
          <p className="text-[13px] tabular">
            {state.running ? (
              `Evaluated ${state.done} of ${total} inputs on X Layer…`
            ) : state.diffs ? (
              <span className="inline-flex items-center gap-1.5 text-bad">
                <X className="size-4" /> {state.diffs} inputs differ from the local evaluation
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-ok">
                <Check className="size-4" strokeWidth={2.5} /> The processor’s eval agrees on all {total} inputs
              </span>
            )}
          </p>
        </>
      ) : (
        <p className="text-[13px] text-fg-muted">The drawing and table above are computed in your browser from the netlist bytes. Ask the processor itself to confirm.</p>
      )}
      <Button variant="secondary" size="sm" onClick={run} loading={state?.running}>
        <Play /> Evaluate all {total} inputs on chain
      </Button>
    </div>
  )
}

export default function PolicyPage() {
  const c = useConsole()
  const policy = usePolicy(c.state.policyCpu, c.state.policyId)
  const labels = useMemo(() => inputLabels(c.state.signers.map((_, i) => signerName(i))), [c.state.signers])
  const n = c.state.signers.length
  const [inputs, setInputs] = useState<number[]>(() => [...Array.from({ length: n }, (_, i) => (i < 2 ? 1 : 0)), 1, 0])
  const toggle = (i: number) => setInputs((v) => v.map((b, j) => (j === i ? 1 - b : b)))

  if (!policy.data || !c.circuit)
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    )
  const d = policy.data
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <Reveal>
          <Card className="overflow-hidden">
            <CardHeader title="Simulator" description="The policy circuit as stored on X Layer. Flip inputs to see what it allows." />
            <CardBody className="space-y-5">
              <InputSwitches labels={labels} inputs={inputs} onToggle={toggle} />
              <div className="rounded-xl border border-line bg-bg-subtle bg-grid px-2 py-4">
                <CircuitDiagram circuit={c.circuit} inputs={inputs} labels={labels} onToggle={toggle} />
              </div>
            </CardBody>
          </Card>
        </Reveal>
        <Reveal delay={0.04}>
          <Card>
            <CardHeader title="Truth table" description={`All ${1 << d.nIn} combinations, computed from the netlist bytes.`} />
            <CardBody>
              <TruthTable circuit={c.circuit} labels={labels} inputs={inputs} onSelect={setInputs} />
            </CardBody>
          </Card>
        </Reveal>
      </div>
      <div className="space-y-6">
        <Reveal delay={0.04}>
          <Card>
            <CardHeader title="What it allows" />
            <CardBody>{d.report ? <RuleSummary report={d.report} /> : <p className="text-[13px] text-bad">This circuit has state, so it cannot be a release policy.</p>}</CardBody>
          </Card>
        </Reveal>
        <Reveal delay={0.06}>
          <Card>
            <CardHeader title="Cross-check on chain" />
            <CardBody>{d.report && <OnChainCheck cpu={c.state.policyCpu} id={c.state.policyId} table={d.report.table} nIn={d.nIn} />}</CardBody>
          </Card>
        </Reveal>
        <Reveal delay={0.08}>
          <Card>
            <CardHeader title="Circuit" action={<Badge tone="neutral" size="sm"><Cpu /> {d.processorName || 'processor'}</Badge>} />
            <CardBody>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5 text-[13px]">
                <dt className="text-fg-muted">Processor</dt>
                <dd><Address value={c.state.policyCpu} explorer={EXPLORER} /></dd>
                <dt className="text-fg-muted">Circuit</dt>
                <dd className="font-mono">#{c.state.policyId.toString()}</dd>
                <dt className="text-fg-muted">Gates</dt>
                <dd className="tabular">{d.gateCount} NAND · {d.nIn} inputs · {d.nOut} output</dd>
                <dt className="text-fg-muted">Netlist</dt>
                <dd className="flex min-w-0 items-center gap-1">
                  <code className="truncate font-mono text-[12px] text-fg-muted">{d.netlist}</code>
                  <CopyButton value={d.netlist} label="Copy netlist" />
                </dd>
              </dl>
              <Button asChild variant="link" className="mt-4">
                <Link to={`/designer?signers=${n}&threshold=${c.report?.cases.delayElapsed.minSigners ?? 2}`}>Design a replacement rule</Link>
              </Button>
            </CardBody>
          </Card>
        </Reveal>
      </div>
    </div>
  )
}
