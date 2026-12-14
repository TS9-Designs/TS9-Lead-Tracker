import { expect, test, type Page } from '@playwright/test'
import { ME, fakeSupabase } from './fake-supabase'

const NADIF = 'nadif@example.com'
// A little ahead, so it is after the moment the app first counted everything as read.
const soon = () => new Date(Date.now() + 5000).toISOString()

async function start(page: Page) {
  const fake = await fakeSupabase(page, { teammates: [{ email: NADIF, name: 'Nadif', role: 'owner' }] })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible()
  await expect(page.getByText('Avery Stone').first()).toBeVisible()
  return fake
}

test('a request from a teammate shows on the bell, and opening the list marks it read', async ({ page }) => {
  const { db, teammate } = await start(page)
  const row = { id: 'req-1', lead_id: 'lead-1', from_email: NADIF, to_email: ME, body: 'Can you check the photos she sent?', created_at: soon(), done_at: null, done_by: null }
  db.lead_requests.push(row)
  teammate('lead_requests', 'INSERT', row)

  const bell = page.getByRole('button', { name: 'Notifications, 1 new' })
  await bell.click()
  const list = page.getByRole('region', { name: 'Notifications' })
  await expect(list.getByRole('listitem')).toHaveText([/Nadif asked you about Avery StoneCan you check the photos she sent\?just now, new$/])
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible()
  await expect.poll(() => db.notification_reads.length).toBe(1)

  await list.getByRole('button', { name: /Avery Stone/ }).click()
  await expect(list).toBeHidden()
  await expect(page.getByRole('dialog', { name: /Avery Stone/ })).toBeVisible()

  // Still read after a reload: it stays in the list, no longer marked new.
  await page.goto('/')
  await page.getByRole('button', { name: 'Notifications', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Notifications' }).getByRole('listitem')).toHaveText([/asked you about Avery Stone.*just now$/])
})

test('a payment a teammate logs shows with its amount, and Escape closes the list', async ({ page }) => {
  const { db, teammate } = await start(page)
  const row = {
    id: 'h-pay', lead_id: 'lead-3', action: 'changed', changed_by: NADIF, changed_at: soon(),
    changes: { payments: { from: [], to: [{ date: '2026-12-14', amount: 2500 }] } },
  }
  db.lead_history.push(row)
  teammate('lead_history', 'INSERT', row)

  await page.getByRole('button', { name: 'Notifications, 1 new' }).click()
  const list = page.getByRole('region', { name: 'Notifications' })
  await expect(list.getByRole('listitem')).toContainText(['Casey Moore paid $2,500Logged by Nadif'])
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeFocused()
})

test('with nothing yet, the list says what will show there', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Notifications', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Notifications' })).toContainText("Nothing yet. You'll hear here when someone @'s you")
})
