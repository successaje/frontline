// Screenshots of app routes for visual review and the README.
//   node scripts/screenshots.mjs [route ...] [--dark] [--mobile] [--out dir] [--base http://localhost:5180] [--full]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const opt = (k, d) => {
  const i = args.indexOf(k)
  return i >= 0 ? args[i + 1] : d
}
const routes = args.filter((a, i) => !a.startsWith('--') && !['--out', '--base', '--wait'].includes(args[i - 1]))
const base = opt('--base', 'http://localhost:5180')
const out = opt('--out', 'screenshots')
const wait = Number(opt('--wait', 900))
mkdirSync(out, { recursive: true })

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
const ctx = await browser.newContext({
  viewport: flag('--mobile') ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  deviceScaleFactor: flag('--mobile') ? 2 : 1,
  colorScheme: flag('--dark') ? 'dark' : 'light',
  reducedMotion: 'no-preference',
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
for (const r of routes.length ? routes : ['/']) {
  await page.goto(base + r, { waitUntil: 'networkidle' })
  await page.waitForTimeout(wait)
  if (flag('--full')) {
    // reveal scroll-triggered sections, then return to the top
    const h = await page.evaluate(() => document.body.scrollHeight)
    for (let y = 0; y < h; y += 500) {
      await page.evaluate((yy) => window.scrollTo(0, yy), y)
      await page.waitForTimeout(120)
    }
    await page.waitForTimeout(700)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(300)
  }
  const name = `${r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'}${flag('--dark') ? '-dark' : ''}${flag('--mobile') ? '-mobile' : ''}.png`
  await page.screenshot({ path: `${out}/${name}`, fullPage: flag('--full') })
  console.log(`${out}/${name}`)
}
if (errors.length) console.log('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'))
await browser.close()
