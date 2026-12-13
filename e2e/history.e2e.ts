import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

const axe = async (page: import('@playwright/test').Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

test('a lead shows who changed what, and a change can be undone', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  await page.goto('/leads')
  await page.getByRole('button', { name: 'Avery Stone', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Avery Stone' })
  await dialog.getByRole('group', { name: 'Stage' }).getByRole('button', { name: 'Call booked' }).click()

  const history = dialog.locator('section', { has: page.getByRole('heading', { name: 'History' }) })
  const line = history.getByRole('listitem').first()
  await expect(line).toContainText('Tester moved it from New lead to Call booked and set the call for')
  await axe(page)

  await expect(line.getByRole('button', { name: 'Undo' })).toHaveAccessibleDescription(/^Tester moved it from New lead/)
  await line.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => db.leads.find((l) => l.id === 'lead-1')?.stage).toBe('New lead')
  expect(db.leads.find((l) => l.id === 'lead-1')?.call_date).toBeNull()
  // Undoing is a change too, and the first change can't be undone twice.
  await expect(history.getByRole('listitem').first()).toContainText('Tester moved it from Call booked to New lead')
  await expect(history.getByRole('listitem').nth(1).getByRole('button', { name: 'Undo' })).toHaveCount(0)
})

test('a deleted lead can be brought back with its progress notes and requests', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  db.lead_updates.push({ id: 'u-1', lead_id: 'lead-3', body: 'Sent the price', author: 'tester@example.com', created_at: '2026-12-01T10:00:00Z' })
  db.lead_requests.push({ id: 'r-1', lead_id: 'lead-3', from_email: 'tester@example.com', to_email: 'ts9designs@gmail.com', body: 'Did they sign?', created_at: '2026-12-01T10:00:00Z', done_at: null, done_by: null })
  await page.goto('/leads')
  await page.getByRole('button', { name: 'Casey Moore', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Casey Moore' })
  await dialog.getByRole('button', { name: 'Delete lead' }).click()
  await dialog.getByRole('button', { name: 'Click again to delete' }).click()
  await expect(page.getByRole('button', { name: 'Casey Moore', exact: true })).toHaveCount(0)

  const deleted = page.getByRole('region', { name: 'Recently deleted' })
  await expect(deleted).toContainText('Casey Moore')
  await expect(deleted).toContainText('deleted by Tester')
  await axe(page)

  await deleted.getByRole('button', { name: 'Bring back Casey Moore' }).click()
  await expect(page.getByRole('button', { name: 'Casey Moore', exact: true })).toBeVisible()
  await expect(deleted).toHaveCount(0)
  expect(db.leads.find((l) => l.id === 'lead-3')).toMatchObject({ name: 'Casey Moore', type: 'Bathroom' })

  await page.getByRole('button', { name: 'Casey Moore', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Casey Moore' })).toContainText('Sent the price')
  await expect(page.getByRole('dialog', { name: 'Casey Moore' })).toContainText('Did they sign?')
  await expect(page.getByRole('dialog', { name: 'Casey Moore' })).toContainText('Tester brought this lead back')
})
