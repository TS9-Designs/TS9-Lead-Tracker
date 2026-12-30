import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase, thisMonth } from './fake-supabase'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768

/** The sidebar on a computer, the tab bar on a phone. Both are labelled "Sections"; only one shows. */
const menu = (page: Page) => page.getByRole('navigation', { name: 'Sections' }).filter({ visible: true })

let fake: Awaited<ReturnType<typeof fakeSupabase>>
test.beforeEach(async ({ page }) => {
  fake = await fakeSupabase(page)
})

test('the dashboard opens with the greeting and this month at a glance', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('tester')
  await expect(page.getByText('Start with')).toBeVisible()
  await expect(menu(page).getByRole('link', { name: isPhone(page) ? 'Home' : 'Dashboard' })).toHaveAttribute('aria-current', 'page')
})

test("every tab fits in the phone's tab bar, even on a small phone", async ({ page }) => {
  test.skip(!isPhone(page), 'The tab bar is on phones only')
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/activity')
  const bar = (await menu(page).boundingBox())!
  const tabs = menu(page).getByRole('link')
  await expect(tabs).toHaveText(['Home', 'Leads', 'Months', 'Activity', 'Settings'])
  for (const tab of await tabs.all()) {
    const box = (await tab.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(bar.x)
    expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width)
    // The words fit inside the tab rather than spilling out of it.
    expect(await tab.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
})

test('every page has its own address, and Back and refresh keep your place', async ({ page }) => {
  await page.goto('/')
  await menu(page).getByRole('link', { name: 'Leads' }).click()
  await expect(page).toHaveURL('/leads')
  await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeVisible()

  await menu(page).getByRole('link', { name: 'Months' }).click()
  await expect(page).toHaveURL('/months')
  await expect(page.getByRole('heading', { name: 'Months', level: 1 })).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL('/leads')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Leads', level: 1 })).toBeVisible()
})

test('a month in the address opens that month', async ({ page }) => {
  await page.goto('/leads/2026-03')
  await expect(page.getByText('March 2026')).toBeVisible()
  await page.getByRole('button', { name: 'Next month' }).click()
  await expect(page).toHaveURL('/leads/2026-04')
  await expect(page.getByText('April 2026')).toBeVisible()
})

test('Leads opens on this month, even with a call booked in the next', async ({ page }) => {
  const next = new Date()
  next.setDate(1)
  next.setMonth(next.getMonth() + 1)
  fake.db.leads[1].call_date = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`
  await page.goto('/leads')
  // Waits for the leads first: until they load, any page shows this month.
  await expect(page.getByRole('button', { name: 'Avery Stone', exact: true })).toBeVisible()
  await expect(page.getByText(new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }))).toBeVisible()
})

test('picking a month on Months opens its leads', async ({ page }) => {
  await page.goto('/months')
  const now = new Date()
  const name = now.toLocaleString('en-US', { month: 'long' })
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await expect(page).toHaveURL(`/leads/${thisMonth()}`)
})

test('a lead opens over the page and closes back to it', async ({ page }) => {
  await page.goto(`/leads/${thisMonth()}`)
  const name = page.getByRole('button', { name: 'Avery Stone' }).first()
  await name.click()

  const dialog = page.getByRole('dialog', { name: /Avery Stone/ })
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/leads/${thisMonth()}\\?lead=lead-1$`))
  // It opens without ringing the Close button; Tab moves into it.
  await expect(dialog.getByRole('button', { name: 'Close' })).not.toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.locator(':focus')).toHaveCount(1)

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(`/leads/${thisMonth()}`)
  // The keyboard goes back to the name that opened it.
  await expect(name).toBeFocused()
})

test('a lead can be linked to, and closing it stays on the page', async ({ page }) => {
  await page.goto('/?lead=lead-2')
  const dialog = page.getByRole('dialog', { name: /Blake Rivers/ })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL('/')
})

test('opening a lead from the dashboard stays on the dashboard, and Back closes it', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Next call/ }).click()
  await expect(page.getByRole('dialog', { name: /Blake Rivers/ })).toBeVisible()
  await expect(page).toHaveURL('/?lead=lead-2')
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page).toHaveURL('/')
})

test('Add lead on the dashboard opens Leads with the form showing', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add lead' }).click()
  await expect(page).toHaveURL(`/leads/${thisMonth()}`)
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toHaveAttribute('aria-expanded', 'true')
})

test('changing page starts at the top', async ({ page }) => {
  test.skip(isPhone(page), 'The dashboard is short on a phone')
  await page.goto('/')
  // Scroll only once the dashboard has filled in, and keep at it: on a slow machine
  // the page can still be too short to scroll when the first wheel turn arrives.
  await expect(page.getByRole('heading', { name: 'Calls coming up' })).toBeVisible()
  await expect.poll(async () => {
    await page.mouse.wheel(0, 2000)
    return page.evaluate(() => window.scrollY)
  }).toBeGreaterThan(0)
  await menu(page).getByRole('link', { name: 'Settings' }).click()
  await expect(page).toHaveURL('/settings')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})
