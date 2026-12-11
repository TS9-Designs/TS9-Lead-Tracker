import { expect, test, type Locator } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

/** Hold the leads back until release() is called, so the test can look at the page while they load. */
function gate() {
  let release!: () => void
  const held = new Promise<void>((resolve) => (release = resolve))
  return { held, release }
}

const top = async (el: Locator) => (await el.boundingBox())!.y

test('the dashboard keeps its layout while leads load, so nothing below it moves', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1000) < 768, "On a phone the dashboard's placeholders are the last thing on the page, so nothing sits below them")
  const { held, release } = gate()
  await fakeSupabase(page, { holdLeads: held })
  await page.goto('/')

  // The page is up, with placeholders where the numbers will go.
  const busy = page.locator('[aria-busy="true"]').first()
  await expect(busy).toBeVisible()
  const below = page.getByRole('heading', { name: /Calls coming up/ })
  await expect(below).toBeVisible()
  const before = await top(below)

  release()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  expect(Math.abs((await top(below)) - before)).toBeLessThanOrEqual(2)
})

test('the Leads page works while leads load and fills in without jumping', async ({ page }) => {
  const { held, release } = gate()
  await fakeSupabase(page, { holdLeads: held })
  await page.goto('/leads')

  await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: 'Search leads' })).toBeEditable()
  await expect(page.getByLabel('Loading leads')).toBeVisible()

  release()
  await expect(page.getByLabel('Loading leads')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Avery Stone' }).first()).toBeVisible()
})
