import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

// the fork deploys under the next free processor number, so read the demo gate's name
const NAME: string = JSON.parse(readFileSync(new URL('../../deployments/fork.json', import.meta.url), 'utf8')).name

const PAGES = ['/', '/check', '/check/localhost%3A5273', '/designer', '/docs', '/console', `/console/${NAME}`, `/console/${NAME}/policy`]

for (const scheme of ['light', 'dark'] as const) {
  for (const path of PAGES) {
    test(`${path} has no accessibility violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(800)
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} × ${v.nodes[0]?.target.join(' ')}`)
      expect(summary, summary.join('\n')).toEqual([])
    })
  }
}
