import { Info, Minus, Plus, Send } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { isAddress, type Address } from 'viem'
import { Button } from '@/components/ui/button'
import { Address as AddressView } from '@/components/ui/identity'
import { Reveal } from '@/components/ui/motion'
import { Tooltip } from '@/components/ui/overlays'
import { Card, CardBody, CardFooter, CardHeader, Field, Input } from '@/components/ui/primitives'
import { EXPLORER } from '@/config/network'
import { signerName } from '@/features/gate/components'
import { encodeGateCall, useGateWrite } from '@/features/gate/hooks'
import { formatDuration } from '@/lib/format'
import { useConsole } from './layout'

function ProposeButton({
  label,
  disabled,
  reason,
  pending,
  onClick,
}: {
  label: string
  disabled?: boolean
  reason: string | null
  pending: string | null
  onClick: () => void
}) {
  return (
    <Tooltip content={reason}>
      <span className="ml-auto">
        <Button size="sm" disabled={!!reason || disabled} loading={pending === label} onClick={onClick}>
          <Send /> Propose
        </Button>
      </span>
    </Tooltip>
  )
}

function Section({ title, description, children, footer }: { title: string; description: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <Reveal>
      <Card>
        <CardHeader title={title} description={description} />
        <CardBody>{children}</CardBody>
        {footer && <CardFooter>{footer}</CardFooter>}
      </Card>
    </Reveal>
  )
}

export default function Settings() {
  const c = useConsole()
  const navigate = useNavigate()
  const { send, pending } = useGateWrite(c.gate)
  const [delayHours, setDelayHours] = useState(String(c.state.delay / 3600))
  const [guardian, setGuardian] = useState('')
  const [uploader, setUploader] = useState('')
  const [signers, setSigners] = useState<string[]>(() => [...c.state.signers])
  const canPropose = c.role.isSigner

  const propose = async (label: string, fn: Parameters<typeof encodeGateCall>[0], args: readonly unknown[]) => {
    const r = await send(label, 'propose', [c.gate, 0n, encodeGateCall(fn, args)], { success: `${label}: proposed` })
    if (r) navigate(`${c.base}/proposals`)
  }

  const delaySec = Math.round(Number(delayHours) * 3600)
  const delayError = !Number.isFinite(delaySec) || delaySec < 0 || delaySec > 30 * 86400 ? 'Between 0 and 720 hours.' : null
  const guardianError = guardian && !isAddress(guardian) ? 'Not an address.' : null
  const uploaderError = uploader && !isAddress(uploader) ? 'Not an address.' : null
  const signersValid = signers.length === c.state.signers.length && signers.every((s) => isAddress(s)) && new Set(signers.map((s) => s.toLowerCase())).size === signers.length
  const signersChanged = signers.some((s, i) => s.toLowerCase() !== c.state.signers[i]?.toLowerCase())

  const disabledReason = c.role.address ? (canPropose ? null : 'Only signers can propose changes.') : 'Connect a signer wallet.'
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex gap-3 rounded-xl border border-brand-line bg-brand-soft p-4 text-[13.5px]">
        <Info className="mt-0.5 size-4 shrink-0 text-brand" />
        <p>
          Every change here is a proposal. It needs the same approvals, the same {formatDuration(c.state.delay)} delay and the same veto
          window as a release, so one stolen key can’t loosen the rules.
        </p>
      </div>

      <Section
        title="Signers"
        description={`The policy circuit has ${c.state.signers.length + 2} inputs, so the gate needs exactly ${c.state.signers.length} signers. To change how many, tape out a new policy first.`}
        footer={
          <>
            <span>Rotating signers cancels every open proposal.</span>
            <ProposeButton label="Change signers" reason={disabledReason} pending={pending} disabled={!signersValid || !signersChanged} onClick={() => propose('Change signers', 'setSigners', [signers as Address[]])} />
          </>
        }
      >
        <div className="space-y-3">
          {signers.map((s, i) => (
            <Field key={i} label={`${signerName(i)}${i === c.role.signerIndex ? ' (you)' : ''}`} htmlFor={`s${i}`} error={s && !isAddress(s) ? 'Not an address.' : null}>
              <Input id={`s${i}`} value={s} onChange={(e) => setSigners((v) => v.map((x, j) => (j === i ? e.target.value.trim() : x)))} className="font-mono text-[13px]" spellCheck={false} />
            </Field>
          ))}
        </div>
      </Section>

      <Section
        title="Delay"
        description="How long a proposal waits before the circuit sees ‘delay passed’. Your guardian reviews during this window."
        footer={<ProposeButton label="Change delay" reason={disabledReason} pending={pending} disabled={!!delayError || delaySec === c.state.delay} onClick={() => propose('Change delay', 'setDelay', [delaySec])} />}
      >
        <Field label="Hours" htmlFor="delay" hint={delayError ? undefined : `= ${formatDuration(delaySec)}`} error={delayError}>
          <Input id="delay" type="number" min={0} max={720} value={delayHours} onChange={(e) => setDelayHours(e.target.value)} className="max-w-40 font-mono" />
        </Field>
      </Section>

      <Section title="Guardians" description="Guardians can veto any proposal. They should watch proposals with the watchtower and act fast.">
        <div className="space-y-2.5">
          {c.state.guardians.map((g) => (
            <div key={g} className="flex items-center justify-between gap-3">
              <AddressView value={g} explorer={EXPLORER} />
              <Tooltip content={disabledReason}>
                <span>
                  <Button variant="ghost" size="xs" disabled={!canPropose} loading={pending === 'Remove guardian'} onClick={() => propose('Remove guardian', 'setGuardian', [g, false])}>
                    <Minus /> Remove
                  </Button>
                </span>
              </Tooltip>
            </div>
          ))}
          <div className="flex items-start gap-2 pt-2">
            <Field label="Add a guardian" htmlFor="guardian" error={guardianError} className="flex-1">
              <Input id="guardian" value={guardian} onChange={(e) => setGuardian(e.target.value.trim())} placeholder="0x…" className="font-mono text-[13px]" />
            </Field>
            <Button className="mt-[23px]" size="md" variant="secondary" disabled={!canPropose || !guardian || !!guardianError} loading={pending === 'Add guardian'} onClick={() => propose('Add guardian', 'setGuardian', [guardian, true])}>
              <Plus /> Propose
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Uploaders" description="CI keys that may write approved bytes to DeWEB. They can never change what is approved.">
        <div className="space-y-2.5">
          {c.state.uploaders.length === 0 && <p className="text-[13px] text-fg-muted">None. Signers can always upload.</p>}
          {c.state.uploaders.map((u) => (
            <div key={u} className="flex items-center justify-between gap-3">
              <AddressView value={u} explorer={EXPLORER} />
              <Button variant="ghost" size="xs" disabled={!canPropose} onClick={() => propose('Remove uploader', 'setUploader', [u, false])}>
                <Minus /> Remove
              </Button>
            </div>
          ))}
          <div className="flex items-start gap-2 pt-2">
            <Field label="Add an uploader" htmlFor="uploader" error={uploaderError} className="flex-1">
              <Input id="uploader" value={uploader} onChange={(e) => setUploader(e.target.value.trim())} placeholder="0x…" className="font-mono text-[13px]" />
            </Field>
            <Button className="mt-[23px]" variant="secondary" disabled={!canPropose || !uploader || !!uploaderError} loading={pending === 'Add uploader'} onClick={() => propose('Add uploader', 'setUploader', [uploader, true])}>
              <Plus /> Propose
            </Button>
          </div>
        </div>
      </Section>
    </div>
  )
}
