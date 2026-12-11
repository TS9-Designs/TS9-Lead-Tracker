import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

/** A tracker left open overnight moves on to the new day, and to the new month, without a reload. */

const longDate = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

/** Start the browser's clock 30 seconds before midnight at the end of `day`, and return the moment after midnight. */
async function justBeforeMidnight(page: Page, day: Date) {
  const before = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 30)
  await page.clock.install({ time: before })
  return { before, after: new Date(before.getTime() + 60_000) }
}

test.beforeEach(async ({ page }) => {
  await fakeSupabase(page)
  // "Who's online" reloads every few seconds and redraws the page, which would update the date by accident.
  // Answer as if its table did not exist, so these tests see only the app's own midnight change.
  await page.route('**/rest/v1/presence*', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"relation does not exist"}' }))
})

test('the date on the dashboard turns over at midnight', async ({ page }) => {
  const { before, after } = await justBeforeMidnight(page, new Date())
  await page.goto('/')
  const date = (d: Date) => page.getByText(longDate(d), { exact: true }).filter({ visible: true })
  await expect(date(before)).toBeVisible()

  await page.clock.runFor('01:00')
  await expect(date(after)).toBeVisible()
  await expect(date(before)).toBeHidden()
})

test("this month's numbers start again when the month changes", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1000) < 768, 'The month summary is in the sidebar, which a phone does not show')
  // The last day of this month: the made-up leads came in this month, so the count is not zero yet.
  const now = new Date()
  await justBeforeMidnight(page, new Date(now.getFullYear(), now.getMonth() + 1, 0))
  await page.goto('/settings')
  const newLeads = page.locator('dl div').filter({ hasText: 'New leads' }).locator('dd')
  await expect(newLeads).not.toHaveText('0')

  await page.clock.runFor('01:00')
  await expect(newLeads).toHaveText('0')
})
