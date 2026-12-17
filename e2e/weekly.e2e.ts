import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const period = (spend: number, leads: number) => ({ spend, leads, reach: 1000 })

test('the dashboard says how the ads and emails did this week against last week', async ({ page }) => {
  await fakeSupabase(page)
  await page.route('**/api/meta-ads-summary', (route) =>
    route.fulfill({
      json: { configured: true, month: period(300, 12), previous: period(250, 10), allTime: period(5000, 200), week: period(120, 6), lastWeek: period(100, 4) },
    }),
  )
  await page.route('**/api/mailchimp-summary', (route) =>
    route.fulfill({
      json: {
        configured: true, contacts: 500, emailSubscribers: 400,
        campaigns: [
          { subject: 'Winter news', sentAt: daysAgo(2), recipients: 400, openRate: 0.45, clickRate: 0.03 },
          { subject: 'Fall news', sentAt: daysAgo(9), recipients: 400, openRate: 0.4, clickRate: 0.02 },
        ],
      },
    }),
  )
  await page.goto('/')

  const week = page.getByRole('region', { name: 'This week in marketing' })
  await expect(week).toContainText("Ads brought 6 leads this week at $20 each, up from 4, and each cost less than last week's $25.")
  await expect(week).toContainText('1 email went out this week, opened by 45% and clicked by 3%. Opens are up 5 points on the week before.')

  const { violations } = await new AxeBuilder({ page }).include('[aria-label="This week in marketing"]').analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})

test('the weekly message stays away when nothing is connected', async ({ page }) => {
  await fakeSupabase(page)
  await page.goto('/')
  await expect(page.getByText('Calls coming up').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'This week in marketing' })).toHaveCount(0)
})

test('scheduled emails show in the Mailchimp card', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1000) < 768, 'The card is on the computer layout')
  await fakeSupabase(page)
  await page.route('**/api/mailchimp-summary', (route) =>
    route.fulfill({
      json: {
        configured: true, contacts: 500, emailSubscribers: 400, campaigns: [],
        scheduledEmails: [{ name: 'Holiday hours', sendAt: new Date(Date.now() + 3 * 86_400_000).toISOString(), recipients: 400 }],
      },
    }),
  )
  await page.goto('/')
  const later = page.getByRole('region', { name: 'Scheduled emails' })
  await expect(later).toContainText('Holiday hours')
  await expect(later).toContainText('400 people')
})
