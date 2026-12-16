import { expect, test } from '@playwright/test'
import { fakeSupabase, unfold } from './fake-supabase'

test('the price quoted shows what a client still owes, in the lead and on the dashboard', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  Object.assign(db.leads[0], { stage: 'Paid / started', payments: [{ date: '2026-12-01', amount: 3500 }] })
  await page.goto(`/leads?lead=${db.leads[0].id}`)
  const dialog = page.getByRole('dialog')
  await unfold(dialog, 'Price, rate and payments')
  const price = dialog.getByRole('textbox', { name: /^Price quoted/ })
  await price.fill('12000')
  await price.blur()
  await expect(dialog.getByText('$8,500 still owed')).toBeVisible()
  await expect(dialog.getByText('of $12,000')).toBeVisible()
  await expect(dialog.getByRole('meter', { name: 'Paid so far' })).toHaveAttribute('aria-valuetext', '$3,500 of $12,000')
  expect(db.leads[0].quote).toBe(12000)
  await unfold(dialog, 'History')
  await expect(dialog.getByText('set the price quoted to $12,000')).toBeVisible()

  // A payment that covers the rest.
  await dialog.getByRole('button', { name: '+ Add a payment' }).click()
  const amounts = dialog.getByRole('textbox', { name: 'Amount paid' })
  await amounts.last().fill('8500')
  await amounts.last().blur()
  await expect(dialog.getByText('Paid in full')).toBeVisible()

  await amounts.last().fill('500')
  await amounts.last().blur()
  await expect(dialog.getByText('$8,000 still owed')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()

  await page.goto('/')
  const owing = page.getByRole('list', { name: 'Clients who still owe' })
  await expect(owing.getByRole('listitem')).toHaveCount(1)
  await expect(owing).toContainText('$8,000 of $12,000')
  await owing.getByRole('button').click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('a proposal with a price is not owed yet', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  Object.assign(db.leads[0], { stage: 'Proposal sent', quote: 9000 })
  await page.goto(`/leads?lead=${db.leads[0].id}`)
  await expect(page.getByRole('dialog').getByText('$9,000 to come once they start')).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('list', { name: 'Clients who still owe' })).toHaveCount(0)
})
