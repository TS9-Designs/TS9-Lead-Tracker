import { expect, test } from '@playwright/test'
import { fakeSupabase, unfold } from './fake-supabase'

const isPhone = (page: import('@playwright/test').Page) => (page.viewportSize()?.width ?? 1000) < 768

test('on a phone, every stage in a lead window shows its name', async ({ page }) => {
  test.skip(!isPhone(page), 'Phones only')
  await fakeSupabase(page)
  await page.goto('/leads?lead=lead-1')
  const stages = page.getByRole('dialog').getByRole('group', { name: 'Stage' }).getByRole('button')
  await expect(stages).toHaveText(['New', 'Contacted', 'Booked', 'Proposal', 'Paid', 'City', 'Lost'])
  for (const stage of await stages.all()) {
    await expect(stage).toBeVisible()
    expect(await stage.evaluate((el) => el.scrollWidth <= el.clientWidth), await stage.innerText()).toBe(true)
  }
  await stages.filter({ hasText: 'Proposal' }).click()
  await expect(stages.filter({ hasText: 'Proposal' })).toHaveAttribute('aria-pressed', 'true')
})

test('the owner is whoever the team list says, whatever their email', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'owner', teammates: [{ email: 'martin@example.com', name: 'Martin', role: 'marketing' }] })
  Object.assign(db.leads[0], { stage: 'Paid / started', payments: [] })
  await page.goto('/')
  // The owner is reminded to add the amount a client paid.
  await expect(page.getByRole('heading', { level: 1 }).locator('..')).toContainText('1 lead needs you today.')
  if (!isPhone(page)) {
    await page.goto('/leads')
    await expect(page.getByText('Money in')).toBeVisible()
  }

  await page.goto('/leads?lead=lead-2')
  await unfold(page.getByRole('dialog'), 'Ask')
  await expect(page.getByRole('combobox', { name: 'Ask who' }).locator('option')).toHaveText(['Ask Martin', 'Ask tester'])
})

test('someone with no role is not handed the unassigned leads or the payment reminders', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: null, teammates: [{ email: 'boss@example.com', name: 'Boss', role: 'owner' }] })
  Object.assign(db.leads[0], { stage: 'Paid / started', payments: [] })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 }).locator('..')).toContainText('Nobody is waiting on you today.')
  if (!isPhone(page)) {
    await page.goto('/leads')
    await expect(page.getByText('Your bonus')).toBeVisible()
  }
})

test('long details in a lead window end in an ellipsis instead of being cut mid-word', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  db.leads[0].type = 'Second-storey addition with a rooftop deck and a garage conversion'
  await page.goto('/leads?lead=lead-1')
  await unfold(page.getByRole('dialog'), 'Project')
  const field = page.getByRole('dialog').getByRole('textbox', { name: 'Project type' })
  await expect(field).toHaveCSS('text-overflow', 'ellipsis')
  expect(await field.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
})
