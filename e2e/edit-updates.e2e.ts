import { expect, test } from '@playwright/test'
import { fakeSupabase, onUpdate, unfold } from './fake-supabase'

const teammates = [{ email: 'nadif@example.com', name: 'Nadif', role: 'owner' as const }]

test('you can fix an update you wrote, and it says it was edited', async ({ page }) => {
  const { db } = await fakeSupabase(page, { teammates })
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog')
  const updates = dialog.getByRole('list', { name: 'Progress updates' })
  await dialog.getByRole('textbox', { name: 'New progress update' }).fill('Sent the pirce')
  await dialog.getByRole('button', { name: 'Add update' }).click()
  const entry = updates.getByRole('listitem').filter({ hasText: 'Sent the pirce' })
  await onUpdate(entry, 'Edit')

  const box = dialog.getByRole('textbox', { name: 'Edit update' })
  await expect(box).toBeFocused()
  await box.fill('Sent the price')
  // Escape stops editing without closing the lead.
  await box.press('Escape')
  await expect(box).toBeHidden()
  await expect(dialog.getByText('Sent the pirce')).toBeVisible()

  await onUpdate(entry, 'Edit')
  await box.fill('Sent the price, $12,000. ')
  await box.pressSequentially('@Na')
  await box.press('Enter')
  await box.pressSequentially('please follow up')
  await box.press('ControlOrMeta+Enter')
  const fixed = updates.getByRole('listitem').filter({ hasText: 'Sent the price, $12,000.' })
  await expect(fixed).toContainText('edited')
  await expect(fixed.getByText('@Nadif', { exact: true })).toBeVisible()
  expect(db.lead_updates[0]).toMatchObject({ body: 'Sent the price, $12,000. @Nadif please follow up' })
  // Newly mentioned, so Nadif is asked.
  await unfold(dialog, 'Ask')
  await expect(dialog.getByText('tester to Nadif')).toBeVisible()
  expect(db.lead_requests).toHaveLength(1)

  // Editing again does not ask him a second time.
  await onUpdate(fixed, 'Edit')
  await box.fill('Sent the price, $12,000. @Nadif please follow up Friday')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('please follow up Friday')).toBeVisible()
  expect(db.lead_requests).toHaveLength(1)
})

test('only the person who wrote an update can edit it', async ({ page }) => {
  const { db } = await fakeSupabase(page, { teammates })
  db.lead_updates.push(
    { id: 'u-his', lead_id: 'lead-1', body: 'Nadif called them', author: 'nadif@example.com', created_at: '2026-12-01T15:00:00Z' },
    { id: 'u-form', lead_id: 'lead-1', body: 'Lead came in through the website form.', author: 'Website form', created_at: '2026-11-30T15:00:00Z' },
  )
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog')
  const updates = dialog.getByRole('list', { name: 'Progress updates' })
  const his = updates.getByRole('listitem').filter({ hasText: 'Nadif called them' })
  await his.getByRole('button', { name: 'More for this update' }).click()
  await expect(his.getByRole('menuitem', { name: 'Remove' })).toBeVisible()
  await expect(his.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0)
})
