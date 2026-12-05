import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

// the fork deploys under the next free processor number, so read the demo gate's name
const NAME: string = JSON.parse(readFileSync(new URL('../../deployments/fork.json', import.meta.url), 'utf8')).name

const DEMO = fileURLToPath(new URL('../../demo/', import.meta.url))
const RPC = 'http://127.0.0.1:8545'
const GATE = `/console/${NAME}`
const rpc = (method: string, params: unknown[] = []) =>
  fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }).then((r) => r.json())

async function connectAs(page: Page, who: string) {
  const header = page.getByRole('banner')
  const menu = header.getByRole('button', { name: /0x/ })
  if (await menu.isVisible().catch(() => false)) {
    await menu.click()
    await page.getByRole('menuitem', { name: 'Disconnect' }).click()
  }
  await header.getByRole('button', { name: 'Connect' }).click()
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${who} \\(dev\\)`) }).click()
  await expect(header.getByRole('button', { name: /0x/ })).toBeVisible()
}

test('a release goes from a build folder to verified, through the circuit', async ({ page }) => {
  // a version bump with identical files: the demo site keeps verifying, and only the new
  // manifest needs uploading because every file is already in the container
  const dir = mkdtempSync(join(tmpdir(), 'frontline-build-'))
  cpSync(join(DEMO, 'site'), dir, { recursive: true })

  await page.goto(`${GATE}/releases/new`)
  await connectAs(page, 'Alice')
  await page.locator('input[type=file]').setInputFiles(dir)
  await expect(page.getByText('0 changed')).toBeVisible()
  const version = await page.getByLabel('Version').inputValue()
  await page.getByRole('button', { name: `Propose release v${version}` }).click()
  await expect(page.getByRole('heading', { name: `Release v${version} proposed` })).toBeVisible()
  await page.getByRole('link', { name: /Open proposal/ }).click()

  // one approval is not enough
  await expect(page.getByText('Needs approvals').first()).toBeVisible()

  await connectAs(page, 'Bob')
  await page.getByRole('button', { name: 'Approve as Bob' }).click()
  await expect(page.getByText('In delay').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Execute' })).toBeDisabled()

  // let 48 hours pass on the fork
  await rpc('evm_increaseTime', [48 * 3600 + 5])
  await rpc('evm_mine')
  await page.reload()
  await expect(page.getByText('Ready to execute').first()).toBeVisible()
  await expect(page.getByText('Matches on-chain eval')).toBeVisible()
  await page.getByRole('button', { name: 'Execute' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Execute' }).click()
  await expect(page.getByText('Executed').first()).toBeVisible()

  // upload the approved bytes to DeWEB (the build is still in this browser)
  await page.goto(`${GATE}/releases`)
  await expect(page.getByRole('button', { name: 'Upload 1 chunk in 1 transaction' })).toBeVisible()
  await page.getByRole('button', { name: /^Upload \d+ chunk/ }).click()
  await expect(page.getByText('Complete')).toBeVisible({ timeout: 60_000 })

  // the public check now reports the new release
  await page.goto('/check/localhost%3A5273')
  await expect(page.getByText('Protected by Frontline')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(`v${version}`, { exact: true }).first()).toBeVisible()
  rmSync(dir, { recursive: true, force: true })
})

test('a guardian veto stops a release for good', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'frontline-build-'))
  cpSync(join(DEMO, 'hijacked'), dir, { recursive: true })
  await page.goto(`${GATE}/releases/new`)
  await connectAs(page, 'Alice')
  await page.locator('input[type=file]').setInputFiles(dir)
  const version = await page.getByLabel('Version').inputValue()
  await page.getByRole('button', { name: `Propose release v${version}` }).click()
  await page.getByRole('link', { name: /Open proposal/ }).click()

  await connectAs(page, 'Guardian')
  await page.getByRole('button', { name: 'Veto as guardian' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Veto proposal' }).click()
  await expect(page.getByText('Vetoed').first()).toBeVisible()
  await expect(page.getByText('A guardian vetoed this proposal.')).toBeVisible()
  rmSync(dir, { recursive: true, force: true })
})
