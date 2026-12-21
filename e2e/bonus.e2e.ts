import { expect, test } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

const paidLead = { stage: 'Paid / started', rate: 5, payments: [{ date: '2026-12-01', amount: 10000 }] }

test('the owner records a bonus payout, and the balance goes down', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'owner', teammates: [{ email: 'martin@example.com', name: 'Martin', role: 'marketing' }] })
  Object.assign(db.leads[0], paidLead)
  await page.goto('/')
  const card = page.getByRole('region', { name: "Martin's bonus" })
  await expect(card.getByRole('definition')).toHaveText(['$500', '$0', '$500'])
  await expect(card).toContainText('No payouts recorded yet. If some was paid before')

  await card.getByRole('button', { name: 'Record a payout' }).click()
  const form = card.getByRole('form', { name: 'Record a payout' })
  // Starts with what is still to pay.
  await expect(form.getByRole('spinbutton', { name: 'Amount' })).toHaveValue('500')
  await form.getByRole('spinbutton', { name: 'Amount' }).fill('300')
  await form.getByRole('textbox', { name: 'Note' }).fill('November bonus')
  await form.getByRole('button', { name: 'Save payout' }).click()
  await expect(form).toBeHidden()
  await expect(card.getByRole('definition')).toHaveText(['$500', '$300', '$200'])
  await expect(card.getByRole('list', { name: 'Payouts' })).toContainText('$300 · ')
  await expect(card.getByRole('list', { name: 'Payouts' })).toContainText('November bonus')
  expect(db.bonus_payouts[0]).toMatchObject({ amount: 300, note: 'November bonus' })

  // Removing takes a second press.
  await card.getByRole('button', { name: /^Remove the \$300 payout/ }).click()
  expect(db.bonus_payouts).toHaveLength(1)
  await card.getByRole('button', { name: 'Yes, remove the $300 payout' }).click()
  await expect(card.getByRole('definition')).toHaveText(['$500', '$0', '$500'])
  expect(db.bonus_payouts).toHaveLength(0)
})

test('marketing sees their bonus and the payouts, but cannot record or remove one', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'marketing', teammates: [{ email: 'nadif@example.com', name: 'Nadif', role: 'owner' }] })
  Object.assign(db.leads[0], paidLead)
  db.bonus_payouts.push({ id: 'p1', amount: 200, paid_on: '2026-12-05', note: 'Part of November', paid_by: 'nadif@example.com', created_at: '2026-12-05T10:00:00Z' })
  await page.goto('/')
  const card = page.getByRole('region', { name: 'Your bonus' })
  await expect(card.getByRole('definition')).toHaveText(['$500', '$200', '$300'])
  await expect(card).toContainText('Part of November')
  await expect(card.getByRole('button')).toHaveCount(0)
})

test('the person earning the bonus hears in the bell when it is paid, and the notice leads to the bonus card', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'marketing', teammates: [{ email: 'nadif@example.com', name: 'Nadif', role: 'owner' }] })
  Object.assign(db.leads[0], paidLead)
  db.bonus_payouts.push({ id: 'p1', amount: 300, paid_on: '2026-12-01', note: 'November bonus', paid_by: 'nadif@example.com', created_at: new Date().toISOString() })
  await page.goto('/leads')

  await page.getByRole('button', { name: 'Notifications', exact: true }).click()
  const bell = page.getByRole('region', { name: 'Notifications' })
  const notice = bell.getByRole('button', { name: /Nadif paid your bonus: \$300/ })
  await expect(notice).toContainText('November bonus')
  await notice.click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('region', { name: 'Your bonus' })).toBeVisible()
})
