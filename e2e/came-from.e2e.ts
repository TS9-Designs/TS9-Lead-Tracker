import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { daysFromNow, fakeSupabase, ME, unfold } from './fake-supabase'

// What the website's form sends as a lead's cameFrom: where the visitor arrived from, first and latest.
const noon = (date: string) => Date.parse(`${date}T12:00:00`)
const google = { ref: 'www.google.com', page: '/permit-estimate.html', at: noon(daysFromNow(0)) }
const chatgpt = { ref: 'chatgpt.com', page: '/guides/adu-permit-drawings.html', at: noon(daysFromNow(-5)), utm: { source: 'chatgpt.com' } }

test('a website lead shows where it came from, and its first visit when that was different', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  db.leads[0].came_from = { first: chatgpt, last: google }
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog', { name: 'Avery Stone' })
  await unfold(dialog, 'Project')

  await expect(dialog.getByText('Came from', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Google', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/^google\.com · landed on \/permit-estimate\.html · /)).toBeVisible()
  await expect(dialog.getByText('First visit', { exact: true })).toBeVisible()
  await expect(dialog.getByText('ChatGPT and other AI', { exact: true })).toBeVisible()
  await expect(dialog.getByText(/^chatgpt\.com · landed on \/guides\/adu-permit-drawings\.html · /)).toBeVisible()

  const { violations } = await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
})

test('a website lead with nothing noted says so, and a lead from elsewhere shows nothing', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  db.leads[1].source = 'Meta lead ad'
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog', { name: 'Avery Stone' })
  await unfold(dialog, 'Project')
  await expect(dialog.getByText('Came from', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Not recorded', { exact: true })).toBeVisible()

  await page.goto('/leads?lead=lead-2')
  const other = page.getByRole('dialog', { name: 'Blake Rivers' })
  await unfold(other, 'Project')
  await expect(other.getByText('Came in', { exact: true })).toBeVisible()
  await expect(other.getByText('Came from', { exact: true })).toHaveCount(0)
})

test('the Website page lists website leads by where they came from, next to the visits from there', async ({ page }) => {
  const fake = await fakeSupabase(page)
  const [a, b] = fake.db.leads
  a.came_from = { first: google, last: google }
  b.came_from = { first: chatgpt, last: chatgpt }
  // The third lead has nothing noted. A Meta lead is not a website lead, whatever it carries.
  fake.db.leads.push({ ...a, id: 'meta-1', name: 'Meta Person', source: 'Meta lead ad' })
  fake.db.site_snapshots.push({
    id: 'snap-1',
    imported_at: new Date().toISOString(),
    imported_by: ME,
    data: {
      rangeStart: daysFromNow(-7),
      rangeEnd: daysFromNow(0),
      sessions: 200,
      botSessions: 5,
      pagesPerSession: 2,
      scrollDepth: 50,
      activeSeconds: 60,
      totalSeconds: 120,
      uniqueUsers: 150,
      newUserSessions: 120,
      returningSessions: 80,
      countries: [],
      rageClicks: 0,
      deadClicks: 0,
      excessiveScrolling: 0,
      quickBacks: 0,
      browsers: [],
      topPages: [],
      events: [],
      referrers: [
        { label: 'www.google.com', sessions: 50 },
        { label: 'chatgpt.com', sessions: 4 },
        { label: 'www.ts9designs.com', sessions: 30 },
        { label: 'l.facebook.com', sessions: 10 },
      ],
      jsErrors: [],
      performance: { score: 90, lcpSeconds: 1.2, inpMs: 100, cls: 0 },
    },
  })
  await page.goto('/website')

  const section = page.getByRole('region', { name: 'Where website leads came from' })
  const row = (name: string) => section.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) })
  await expect(row('Google')).toContainText('50')
  await expect(row('Google')).toContainText('2%')
  await expect(row('ChatGPT and other AI')).toContainText('25%')
  await expect(row('Facebook and Instagram').getByRole('cell').nth(2)).toHaveText('0')
  await expect(row('Not recorded').getByRole('cell').nth(2)).toHaveText('1')
  // Moving between our own pages is not a way in.
  await expect(row('Our own site')).toHaveCount(0)
  // Nothing noted goes last.
  await expect(section.getByRole('row').last()).toContainText('Not recorded')

  const { violations } = await new AxeBuilder({ page }).include('section[aria-labelledby="lead-channels"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})
