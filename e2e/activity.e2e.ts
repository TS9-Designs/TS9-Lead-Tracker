import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

const ago = (hours: number) => new Date(Date.now() - hours * 3600e3).toISOString()

test('the Activity page shows what everyone changed, by day, and who did it', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  yesterday.setHours(12, 0, 0, 0)
  db.lead_history.push(
    { id: 'h1', lead_id: 'lead-1', action: 'changed', changes: { stage: { from: 'New lead', to: 'Contacted' } }, changed_by: 'nadif@ts9designs.com', changed_at: ago(0.1) },
    { id: 'h2', lead_id: 'lead-2', action: 'changed', changes: { payments: { from: [], to: [{ date: '2026-12-01', amount: 2500 }] } }, changed_by: 'nadif@ts9designs.com', changed_at: ago(0.2) },
    { id: 'h3', lead_id: 'lead-3', action: 'created', changes: {}, changed_by: 'Cal.com', changed_at: yesterday.toISOString() },
    { id: 'h4', lead_id: 'gone-1', action: 'deleted', changes: { lead: { id: 'gone-1', name: 'Gone Gary' } }, changed_by: 'martin@x.com', changed_at: yesterday.toISOString() },
    { id: 'h5', lead_id: 'lead-1', action: 'changed', changes: { note: { from: '', to: 'x' } }, changed_by: 'martin@x.com', changed_at: ago(24 * 20) },
  )
  await page.goto('/')
  await page.getByRole('link', { name: 'Activity' }).first().click()
  await expect(page).toHaveURL(/\/activity$/)

  const summary = page.getByRole('region', { name: 'Summary' })
  await expect(summary).toContainText('Nadif moved 1 lead to Contacted and added 1 payment worth $2,500.')
  await expect(summary).toContainText('Cal.com added 1 lead.')
  await expect(summary).toContainText('Martin deleted 1 lead.')
  // The change from 20 days ago is outside this week.
  await expect(summary).not.toContainText('other edit')

  const todayGroup = page.getByRole('region', { name: /^Today/ })
  await expect(todayGroup.getByRole('listitem')).toHaveCount(2)
  await expect(todayGroup.getByRole('listitem').first()).toContainText('Avery StoneNadif moved it from New lead to Contacted')
  await expect(page.getByRole('region', { name: /^Yesterday/ })).toContainText('Gone Gary')

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])

  await page.getByRole('group', { name: 'Who' }).getByRole('button', { name: 'Martin' }).click()
  await expect(page.getByRole('region', { name: /^Today/ })).toHaveCount(0)
  await page.getByRole('group', { name: 'When' }).getByRole('button', { name: 'This month' }).click()
  await expect(summary).toContainText('Martin deleted 1 lead and made 1 other edit.')

  await page.getByRole('group', { name: 'Who' }).getByRole('button', { name: 'Everyone' }).click()
  await page.getByRole('button', { name: 'Blake Rivers', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Blake Rivers' })).toBeVisible()
})
