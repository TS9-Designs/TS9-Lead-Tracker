import { expect, test, type Page } from '@playwright/test'
import { ME, fakeSupabase, unfold, type Db } from './fake-supabase'

/**
 * Changing leads: what someone does with them every day. Each test checks both what the screen shows
 * and what reached the (pretend) database, so a change that only looks saved fails.
 */

let fake: Awaited<ReturnType<typeof fakeSupabase>>
let db: Db

test.beforeEach(async ({ page }) => {
  fake = await fakeSupabase(page)
  db = fake.db
})

const lead = (id: string) => db.leads.find((l) => l.id === id)

/** Open a lead's window from the Leads page by its name. */
async function openLead(page: Page, name: string) {
  await page.goto('/leads')
  await page.getByRole('button', { name, exact: true }).click()
  const dialog = page.getByRole('dialog', { name })
  await expect(dialog).toBeVisible()
  return dialog
}

test('changing a stage on the Leads page saves it, and booking a call dates it today', async ({ page }) => {
  await page.goto('/leads')
  await page.getByLabel('Stage for Avery Stone').selectOption('Call booked')

  await expect.poll(() => lead('lead-1')?.stage).toBe('Call booked')
  expect(lead('lead-1')?.call_date).toBe(new Date().toLocaleDateString('en-CA'))
  expect(lead('lead-1')?.updated_by).toBe(ME)

  // Still there after a reload: it came back from the database, not from the page's memory.
  await page.reload()
  await expect(page.getByLabel('Stage for Avery Stone')).toHaveValue('Call booked')
})

test('a new lead shows in the list and is saved with what was typed', async ({ page }) => {
  await page.goto('/leads')
  await page.getByRole('button', { name: 'Add lead' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Drew Park')
  await page.getByRole('textbox', { name: 'Size', exact: true }).fill('6000 sq ft')
  await page.getByRole('textbox', { name: 'Where', exact: true }).fill('Shelbyville')
  await page.getByRole('button', { name: 'Add lead', exact: true }).click()

  await expect(page.getByRole('button', { name: 'Drew Park', exact: true })).toBeVisible()
  // The form goes away once the lead is in.
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toBeHidden()

  const saved = db.leads.find((l) => l.name === 'Drew Park')
  expect(saved).toMatchObject({ stage: 'New lead', size_text: '6000 sq ft', location: 'Shelbyville', band: 'big', updated_by: ME })
})

test('details typed in a lead window are saved when you move on', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')
  await unfold(dialog, 'Project')
  await unfold(dialog, 'Notes')

  await dialog.getByLabel('Project type').fill('Garage conversion')
  await dialog.getByLabel('Notes').fill('Wants to start in spring')
  // Saving happens when the field loses focus.
  await dialog.getByLabel('Location').focus()

  await expect.poll(() => lead('lead-1')?.note).toBe('Wants to start in spring')
  expect(lead('lead-1')?.type).toBe('Garage conversion')

  await page.reload()
  await unfold(page.getByRole('dialog', { name: 'Avery Stone' }), 'Notes')
  await expect(page.getByRole('dialog', { name: 'Avery Stone' }).getByLabel('Notes')).toHaveValue('Wants to start in spring')
})

test('a progress update shows in the lead window and is saved under your name', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')

  await dialog.getByLabel('New progress update').fill('Left a voicemail')
  await dialog.getByRole('button', { name: 'Add update' }).click()

  await expect(dialog.getByRole('listitem').filter({ hasText: 'Left a voicemail' })).toBeVisible()
  await expect(dialog.getByLabel('New progress update')).toHaveValue('')
  await expect(dialog.getByText('No updates yet.')).toBeHidden()
  expect(db.lead_updates).toEqual([expect.objectContaining({ lead_id: 'lead-1', body: 'Left a voicemail', author: ME })])
})

test('a payment adds up the total paid and is saved', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')
  await unfold(dialog, 'Price, rate and payments')

  await dialog.getByRole('button', { name: 'Add a payment' }).click()
  await dialog.getByLabel('Amount paid').fill('1500')
  await dialog.getByLabel('Amount paid').blur()

  await expect(dialog.getByText('Total paid').locator('..')).toContainText('$1,500')
  // Shown as money once you move on, and as a plain number again to edit.
  await expect(dialog.getByLabel('Amount paid')).toHaveValue('$1,500')
  await dialog.getByLabel('Amount paid').focus()
  await expect(dialog.getByLabel('Amount paid')).toHaveValue('1500')
  await expect.poll(() => lead('lead-1')?.payments).toEqual([{ date: new Date().toLocaleDateString('en-CA'), amount: 1500 }])
})

test('deleting a lead takes it off the list and out of the database, and Undo brings it back', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')

  await dialog.getByRole('button', { name: 'Delete lead' }).click()

  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Avery Stone', exact: true })).toBeHidden()
  expect(lead('lead-1')).toBeUndefined()

  const status = page.getByRole('status').filter({ hasText: 'Avery Stone deleted' })
  await status.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Avery Stone', exact: true })).toBeVisible()
  await expect(status).toBeHidden()
  expect(lead('lead-1')).toMatchObject({ name: 'Avery Stone' })
})

test('the note that a lead was deleted stays until it is dismissed', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')
  await dialog.getByRole('button', { name: 'Delete lead' }).click()

  const status = page.getByRole('status').filter({ hasText: 'Avery Stone deleted' })
  await page.clock.install()
  await page.clock.runFor(60_000)
  await expect(status).toBeVisible()
  await status.getByRole('button', { name: 'Dismiss' }).click()
  await expect(status).toBeHidden()
  expect(lead('lead-1')).toBeUndefined()
})

test("a teammate's changes show without a reload", async ({ page }) => {
  await page.goto('/leads')
  await expect(page.getByRole('button', { name: 'Avery Stone', exact: true })).toBeVisible()

  fake.teammate('leads', 'UPDATE', { id: 'lead-1', name: 'Avery Stone-Lee' })
  await expect(page.getByRole('button', { name: 'Avery Stone-Lee', exact: true })).toBeVisible()

  fake.teammate('leads', 'DELETE', { id: 'lead-3' })
  await expect(page.getByRole('button', { name: 'Casey Moore', exact: true })).toBeHidden()
})

test('a new lead shows even when the live updates have dropped', async ({ page }) => {
  fake.pauseLive()
  await page.goto('/leads')
  await page.getByRole('button', { name: 'Add lead' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Drew Park')
  await page.getByRole('button', { name: 'Add lead', exact: true }).click()

  await expect(page.getByRole('button', { name: 'Drew Park', exact: true })).toBeVisible()
})

test('a deleted lead goes even when the live updates have dropped', async ({ page }) => {
  fake.pauseLive()
  const dialog = await openLead(page, 'Avery Stone')
  await dialog.getByRole('button', { name: 'Delete lead' }).click()

  await expect(page.getByRole('button', { name: 'Avery Stone', exact: true })).toBeHidden()
})

test('a stage change that does not save goes back, and says so', async ({ page }) => {
  await page.goto('/leads')
  fake.refuseSaves()
  await page.getByLabel('Stage for Avery Stone').selectOption('Call booked')

  await expect(page.getByRole('alert')).toContainText('Could not save')
  await expect(page.getByLabel('Stage for Avery Stone')).toHaveValue('New lead')
  expect(lead('lead-1')?.stage).toBe('New lead')
})

test('a note that does not save goes back to what was saved', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')
  await unfold(dialog, 'Notes')
  await unfold(dialog, 'Project')
  fake.refuseSaves()
  await dialog.getByLabel('Notes').fill('Wants to start in spring')
  await dialog.getByLabel('Location').focus()

  // Shown in the window, not behind it.
  await expect(dialog.getByRole('alert')).toContainText('Could not save')
  await expect(dialog.getByLabel('Notes')).toHaveValue('')
})

test('a lead that does not save keeps what was typed in the form', async ({ page }) => {
  await page.goto('/leads')
  fake.refuseSaves()
  await page.getByRole('button', { name: 'Add lead' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Drew Park')
  await page.getByRole('button', { name: 'Add lead', exact: true }).click()

  await expect(page.getByRole('alert')).toContainText('Could not add')
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Drew Park')
  expect(db.leads.some((l) => l.name === 'Drew Park')).toBe(false)
})

test("changes made while the connection was down show once it is back", async ({ page }) => {
  await page.goto('/leads')
  await expect(page.getByRole('button', { name: 'Avery Stone', exact: true })).toBeVisible()

  fake.dropLive()
  // A teammate saves while this tab is cut off, so the live update never reaches it.
  Object.assign(lead('lead-1')!, { name: 'Avery Stone-Lee' })

  await expect(page.getByRole('button', { name: 'Avery Stone-Lee', exact: true })).toBeVisible({ timeout: 15_000 })
})

test('the stage can be changed in the lead window', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')
  await dialog.getByRole('group', { name: 'Stage' }).getByRole('button', { name: 'Call booked' }).click()

  await expect.poll(() => lead('lead-1')?.stage).toBe('Call booked')
  await expect(dialog.getByRole('button', { name: 'Call booked' })).toHaveAttribute('aria-pressed', 'true')
  // Booking a call dates it today, as on the Leads page.
  await expect(dialog.getByLabel('Call date')).toHaveValue(new Date().toLocaleDateString('en-CA'))
})

test('Close stays in reach at the bottom of a long lead window', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')
  await dialog.getByRole('button', { name: 'Delete lead' }).scrollIntoViewIfNeeded()

  await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
})

test('a quick update adds the line and moves a new lead on to Contacted', async ({ page }) => {
  const dialog = await openLead(page, 'Avery Stone')
  await dialog.getByRole('group', { name: 'Quick updates' }).getByRole('button', { name: /^Called, no answer/ }).click()

  await expect(dialog.getByRole('listitem').filter({ hasText: 'Called, no answer.' })).toBeVisible()
  await expect.poll(() => lead('lead-1')?.stage).toBe('Contacted')
  expect(db.lead_updates).toEqual([expect.objectContaining({ lead_id: 'lead-1', body: 'Called, no answer.', author: ME })])

  // Already contacted: another call is logged, and the stage stays put.
  await dialog.getByRole('button', { name: /^Left a voicemail/ }).click()
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Left a voicemail.' })).toBeVisible()
  expect(lead('lead-1')?.stage).toBe('Contacted')
})
