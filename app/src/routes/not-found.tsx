import { ArrowRight } from 'lucide-react'
import { motion } from 'motion/react'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Container } from '@/components/ui/primitives'

export default function NotFound() {
  const { pathname } = useLocation()
  return (
    <Container className="flex flex-1 flex-col items-center justify-center py-28 text-center">
      <title>Not found · Frontline</title>
      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="font-mono text-[13px] text-fg-subtle"
      >
        404 · {pathname}
      </motion.p>
      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="mt-3 text-4xl font-semibold tracking-tight">
        This page isn’t in the approved release
      </motion.h1>
      <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-3 max-w-md text-[15px] text-fg-muted">
        Nothing lives at this address. Check the link, or start from one of these.
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mt-8 flex gap-2">
        <Button asChild variant="secondary">
          <Link to="/">Home</Link>
        </Button>
        <Button asChild>
          <Link to="/check">
            Check a site <ArrowRight />
          </Link>
        </Button>
      </motion.div>
    </Container>
  )
}
