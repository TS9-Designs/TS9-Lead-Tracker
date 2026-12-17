import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768
const today = new Date().toLocaleDateString('en-CA')
// The 1st of a month some months back, which is always inside the card's six months.
const monthsAgo = (n: number) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth() - n, 1).toLocaleDateString('en-CA')
}
const hoursAgo = (n: number) => new Date(Date.now() - n * 3_600_000).toISOString()
const card = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Texts', exact: true }) })

/** Mailchimp answering with two sends this week and one the week before. */
async function sentTexts(page: Page) {
  await page.route('**/api/mailchimp-summary', (route) =>
    route.fulfill({
      json: {
        configured: true, contacts: 500, emailSubscribers: 400, campaigns: [],
        texts: [
          { sentAt: hoursAgo(2), texts: 300 },
          { sentAt: hoursAgo(50), texts: 200 },
          { sentAt: hoursAgo(24 * 9), texts: 400 },
        ],
        scheduledTexts: [{ name: 'Holiday offer', sendAt: hoursAgo(-48), recipients: 250 }],
      },
    }),
  )
}

test('the home page shows the texts sent each week and how leads from texts are doing', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  await sentTexts(page)
  Object.assign(db.leads[0], { source: 'SMS reply', lead_date: today })
  Object.assign(db.leads[1], { source: 'SMS reply', lead_date: monthsAgo(2), stage: 'Paid / started', payments: [{ date: monthsAgo(1), amount: 4000 }] })
  await page.goto('/')

  if (isPhone(page)) {
    await expect(page.getByText('Texts sent this week').locator('..')).toContainText('500')
    await expect(page.getByText('Texts sent this week').locator('..')).toContainText('in 2 sends · 1 scheduled')
    await expect(page.getByText('Leads from texts this month').locator('..')).toContainText('of this month’s leads')
    return
  }
  const texts = card(page)
  await expect(texts).toContainText('500texts sent this week')
  await expect(texts).toContainText('in 2 sends')
  await expect(texts.getByRole('img', { name: /^Texts sent each week, oldest first: / })).toBeVisible()
  const later = texts.getByRole('region', { name: 'Scheduled texts' })
  await expect(later).toContainText('Holiday offer')
  await expect(later).toContainText('250 texts')
  await expect(texts).toContainText('Leads from texts, last 6 months: 2 · 1 booked a call (50%) · 1 paid · $4,000 in fees.')
})

test('once the SMS plan is set, the card estimates the credits left, for the whole team', async ({ page }) => {
  test.skip(isPhone(page), 'The card is on the computer layout')
  const { db } = await fakeSupabase(page)
  await sentTexts(page)
  await page.goto('/')

  const texts = card(page)
  await texts.getByRole('button', { name: 'Set your plan' }).click()
  const form = texts.getByRole('form', { name: 'SMS plan' })
  await form.getByLabel('Credits each month').fill('2,000')
  // A renewal day after today's would count last month's sends too, so renew today.
  await form.getByLabel('Renews on day').selectOption(String(new Date().getDate()))
  await form.getByRole('button', { name: 'Save plan' }).click()

  await expect(form).toBeHidden()
  // Only the send two hours ago is certain to fall after today's renewal.
  await expect(texts).toContainText(/credits left of 2,000/)
  expect(db.sms_plan).toEqual([expect.objectContaining({ id: 1, credits: 2000, renew_day: new Date().getDate() })])

  await page.reload()
  await expect(card(page)).toContainText('credits left of 2,000')
  await expect(card(page).getByRole('button', { name: 'Edit plan' })).toBeVisible()
})

test('the plan form says what is wrong with the credits', async ({ page }) => {
  test.skip(isPhone(page), 'The card is on the computer layout')
  await fakeSupabase(page)
  await sentTexts(page)
  await page.goto('/')
  await card(page).getByRole('button', { name: 'Set your plan' }).click()
  await card(page).getByRole('button', { name: 'Save plan' }).click()
  await expect(card(page).getByRole('alert')).toHaveText('Enter the credits as a whole number.')
})

test('the texts card can be hidden in Settings', async ({ page }) => {
  test.skip(isPhone(page), 'The card is on the computer layout')
  const { db } = await fakeSupabase(page)
  Object.assign(db.leads[0], { source: 'SMS reply', lead_date: today })
  await page.goto('/settings')
  await page.getByRole('checkbox', { name: 'Texts' }).uncheck()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'The details' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Texts', exact: true })).toHaveCount(0)
})

test('without Mailchimp or leads from texts, the card says how to fill it', async ({ page }) => {
  test.skip(isPhone(page), 'The card is on the computer layout')
  await fakeSupabase(page)
  await page.goto('/')
  await expect(card(page)).toContainText('Add the Mailchimp API key in Netlify to see texts sent.')
  await expect(card(page)).toContainText('No leads from texts yet.')
})
