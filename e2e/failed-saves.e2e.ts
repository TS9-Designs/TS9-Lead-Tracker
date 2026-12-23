import { expect, test } from '@playwright/test'
import { fakeSupabase, onUpdate } from './fake-supabase'

const teammates = [{ email: 'nadif@example.com', name: 'Nadif', role: 'owner' as const }]

test('an update that does not save keeps its text and asks nobody', async ({ page }) => {
  const fake = await fakeSupabase(page, { teammates })
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog')
  fake.refuseSaves()
  const box = dialog.getByRole('textbox', { name: 'New progress update' })
  await box.fill('@Nadif can you check the photos she sent?')
  await dialog.getByRole('button', { name: 'Add update' }).click()

  await expect(dialog.getByRole('alert')).toContainText('Could not add the update')
  await expect(box).toHaveValue('@Nadif can you check the photos she sent?')
  expect(fake.db.lead_requests).toEqual([])
})

test('a change to an update that does not save stays open to try again', async ({ page }) => {
  const fake = await fakeSupabase(page, { teammates })
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox', { name: 'New progress update' }).fill('Sent the pirce')
  await dialog.getByRole('button', { name: 'Add update' }).click()
  await onUpdate(dialog.getByRole('list', { name: 'Progress updates' }).getByRole('listitem'), 'Edit')

  fake.refuseSaves()
  const box = dialog.getByRole('textbox', { name: 'Edit update' })
  await box.fill('Sent the price')
  await box.press('ControlOrMeta+Enter')
  await expect(dialog.getByRole('alert')).toContainText('Could not change the update')
  await expect(box).toHaveValue('Sent the price')
})

test('a quick update that does not save leaves the stage where it was', async ({ page }) => {
  const fake = await fakeSupabase(page)
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog')
  // Only the note fails, so a stage change would go through.
  fake.refuseSaves('lead_updates')
  await dialog.getByRole('group', { name: 'Quick updates' }).getByRole('button', { name: /Texted/ }).click()
  await expect(dialog.getByRole('alert')).toContainText('Could not add the update')
  expect(fake.db.leads.find((l) => l.id === 'lead-1')?.stage).toBe('New lead')
})

test('a save that cannot reach the internet says so in plain words', async ({ page }) => {
  await fakeSupabase(page)
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog')
  // Like losing signal: the request never gets an answer.
  await page.route('**/rest/v1/lead_updates**', (route) => (route.request().method() === 'POST' ? route.abort('internetdisconnected') : route.fallback()))
  await dialog.getByRole('textbox', { name: 'New progress update' }).fill('Left a voicemail')
  await dialog.getByRole('button', { name: 'Add update' }).click()
  const alert = dialog.getByRole('alert')
  await expect(alert).toContainText('Could not add the update. The tracker couldn’t reach the internet. Check your connection and try again.')
  await expect(alert).not.toContainText('TypeError')
})

test('a refused save says why without the database’s words', async ({ page }) => {
  const fake = await fakeSupabase(page)
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog')
  fake.refuseSaves()
  await dialog.getByRole('textbox', { name: 'New progress update' }).fill('Left a voicemail')
  await dialog.getByRole('button', { name: 'Add update' }).click()
  await expect(dialog.getByRole('alert')).toContainText('Could not add the update. You don’t have permission to do that.')
})
