import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

test('the Months page shows which sources turn into paying clients', async ({ page }) => {
  const fake = await fakeSupabase(page)
  const [a, b, c] = fake.db.leads
  const base = { ...a }
  Object.assign(a, { source: 'Referral', stage: 'Paid / started', payments: [{ date: a.lead_date, amount: 4000 }] })
  Object.assign(b, { source: 'Referral' })
  Object.assign(c, { source: 'Referral', stage: 'City approval', payments: [{ date: c.lead_date, amount: 1000 }] })
  for (let i = 0; i < 4; i++) fake.db.leads.push({ ...base, id: `meta-${i}`, name: `Meta ${i}`, source: 'Meta lead ad' })
  await page.goto('/months')

  const sources = page.getByRole('region', { name: 'Where paying clients come from' })
  await expect(sources).toContainText('Referral turns the most leads into paying clients (67%). It also brought the most money: $5,000.')
  const referral = sources.getByRole('listitem').filter({ hasText: 'Referral' })
  await expect(referral).toContainText('3')
  await expect(referral).toContainText('$5,000')
  await expect(sources.getByRole('listitem').filter({ hasText: 'Meta lead ad' })).toContainText('$0')

  const { violations } = await new AxeBuilder({ page }).include('#sources-title').include('section[aria-labelledby="sources-title"]').analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})
