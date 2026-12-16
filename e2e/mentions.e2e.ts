import { expect, test } from '@playwright/test'
import { fakeSupabase, unfold } from './fake-supabase'

test('typing @ in an update offers the team, and mentioning someone sends them a request', async ({ page }) => {
  const { db } = await fakeSupabase(page, { teammates: [{ email: 'nadif@example.com', name: 'Nadif', role: 'owner' }] })
  await page.goto('/leads?lead=lead-1')
  const box = page.getByRole('dialog').getByRole('textbox', { name: 'New progress update' })
  await box.fill('Client texted a photo of the lot. ')
  await box.pressSequentially('@na')
  const list = page.getByRole('listbox', { name: 'People to mention' })
  await expect(list.getByRole('option')).toHaveText(['@Nadif'])
  await box.press('Enter')
  await expect(list).toBeHidden()
  await box.pressSequentially('can you check it?')
  await expect(box).toHaveValue('Client texted a photo of the lot. @Nadif can you check it?')
  await page.getByRole('button', { name: 'Add update' }).click()

  const entry = page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Client texted a photo' })
  await expect(entry.getByText('@Nadif', { exact: true })).toHaveClass(/bg-mark-soft/)
  await unfold(page.getByRole('dialog'), 'Ask')
  await expect(page.getByRole('dialog').getByText('tester to Nadif')).toBeVisible()
  expect(db.lead_requests).toHaveLength(1)
  expect(db.lead_requests[0]).toMatchObject({ to_email: 'nadif@example.com', body: 'Client texted a photo of the lot. @Nadif can you check it?' })
})

test('Escape closes the list of people without closing the lead', async ({ page }) => {
  await fakeSupabase(page, { teammates: [{ email: 'nadif@example.com', name: 'Nadif', role: 'owner' }] })
  await page.goto('/leads?lead=lead-1')
  const box = page.getByRole('dialog').getByRole('textbox', { name: 'New progress update' })
  await box.pressSequentially('@')
  await expect(page.getByRole('listbox', { name: 'People to mention' })).toBeVisible()
  await box.press('Escape')
  await expect(page.getByRole('listbox', { name: 'People to mention' })).toBeHidden()
  await expect(page.getByRole('dialog')).toBeVisible()
  // Nobody is asked when nobody is mentioned.
  await box.fill('Sent the revised drawings')
  await page.getByRole('button', { name: 'Add update' }).click()
  await expect(page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Sent the revised drawings' })).toBeVisible()
  await expect(page.getByRole('dialog').getByText('tester to Nadif')).toHaveCount(0)
})
