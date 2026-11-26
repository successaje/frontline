import { ListChecks, Plus } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/overlays'
import { Card, EmptyState, Skeleton } from '@/components/ui/primitives'
import { ProposalRow } from '@/features/gate/components'
import { isOpen } from '@/lib/proposals'
import { useConsole } from './layout'

type Filter = 'open' | 'all' | 'closed'

export default function Proposals() {
  const c = useConsole()
  const [filter, setFilter] = useState<Filter>('open')
  const list = c.proposals?.filter((p) => (filter === 'all' ? true : filter === 'open' ? isOpen(p.info.status) : !isOpen(p.info.status)))
  const counts = {
    open: c.proposals?.filter((p) => isOpen(p.info.status)).length ?? 0,
    all: c.proposals?.length ?? 0,
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Filter>
          label="Filter proposals"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: `Open · ${counts.open}` },
            { value: 'closed', label: 'Closed' },
            { value: 'all', label: `All · ${counts.all}` },
          ]}
        />
        <Button asChild size="sm">
          <Link to={`${c.base}/releases/new`}>
            <Plus /> New release
          </Link>
        </Button>
      </div>
      <Card className="overflow-hidden">
        {!list ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : list.length ? (
          <ul className="divide-y divide-line">
            <AnimatePresence initial={false} mode="popLayout">
              {list.map((p) => (
                <ProposalRow key={p.id} p={p} gate={c.gate} signers={c.state.signers} href={`${c.base}/proposals/${p.id}`} />
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <EmptyState
            icon={<ListChecks />}
            title={filter === 'open' ? 'No open proposals' : 'Nothing here yet'}
            description={filter === 'open' ? 'Everything proposed has been executed, vetoed or has expired.' : 'Every change to this gate starts as a proposal.'}
          />
        )}
      </Card>
    </div>
  )
}
