import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768
const today = new Date().toLocaleDateString('en-CA')
// The 1st of a month some months back, which is always inside the card's six months.
const monthsAgo = (n: number) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() - n, 1).toLocaleDateString('en-CA')
}

test('the home page shows how leads from texts are doing', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  Object.assign(db.leads[0], { source: 'SMS reply', lead_date: today })
  Object.assign(db.leads[1], { source: 'SMS reply', lead_date: monthsAgo(2), stage: 'Paid / started', payments: [{ date: monthsAgo(1), amount: 4000 }] })
  await page.goto('/')

  if (isPhone(page)) {
    const figure = page.getByText('Leads from texts this month').locator('..')
    await expect(figure).toContainText('1')
    await expect(figure).toContainText('of this month’s leads')
    return
  }
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Leads from texts' }) })
  await expect(card).toContainText('1this month')
  await expect(card.getByRole('img', { name: /^Leads from texts each month: / })).toBeVisible()
  await expect(card).toContainText('Last 6 months: 2 leads · 1 booked a call (50%) · 1 paid · $4,000 in fees.')
})

test('the texts card can be hidden in Settings', async ({ page }) => {
  test.skip(isPhone(page), 'The card is on the computer layout')
  const { db } = await fakeSupabase(page)
  Object.assign(db.leads[0], { source: 'SMS reply', lead_date: today })
  await page.goto('/settings')
  await page.getByRole('checkbox', { name: 'Leads from texts' }).uncheck()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'The details' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Leads from texts' })).toHaveCount(0)
})

test('with no leads from texts, the card says how to get them there', async ({ page }) => {
  test.skip(isPhone(page), 'The card is on the computer layout')
  await fakeSupabase(page)
  await page.goto('/')
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Leads from texts' }) })).toContainText('No leads from texts yet.')
})
