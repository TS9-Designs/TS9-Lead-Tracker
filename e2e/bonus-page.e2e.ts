import { expect, test, type Page } from '@playwright/test'
import { daysFromNow, fakeSupabase, ME } from './fake-supabase'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768
const martin = { email: 'martin@example.com', name: 'Martin', role: 'marketing' as const }
const nadif = { email: 'nadif@example.com', name: 'Nadif', role: 'owner' as const }
// $10,000 paid at 5%: a $500 bonus.
const paid = { stage: 'Paid / started', rate: 5, payments: [{ date: daysFromNow(-10), amount: 10000 }] }

const clients = (page: Page) => page.getByRole('list', { name: 'Clients' }).getByRole('listitem')
const client = (page: Page, name: string) => clients(page).filter({ hasText: name })

test('the Bonus page lists each client the bonus came from, with the fees paid, the rate and the bonus', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'owner', teammates: [martin] })
  Object.assign(db.leads[0], paid)
  // A paid client with no payment logged yet, so it can be added here.
  Object.assign(db.leads[2], { stage: 'City approval', rate: 5 })
  await page.goto('/bonus')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bonus')
  await expect(page.getByRole('region', { name: "Martin's bonus" }).getByRole('definition')).toHaveText(['$500', '$0', '$500'])
  await expect(clients(page)).toHaveCount(2)
  await expect(clients(page).first()).toContainText('Avery Stone')
  await expect(clients(page).first()).toContainText('$10,000')
  await expect(clients(page).first()).toContainText('Bonus $500')
  await expect(clients(page).first().getByRole('spinbutton', { name: 'Bonus rate for Avery Stone' })).toHaveValue('5')
  await expect(clients(page).last()).toContainText('Casey Moore')
  await expect(clients(page).last()).toContainText('No payment yet')
  // A call booked and nothing paid: not a client yet.
  await expect(page.getByRole('list', { name: 'Clients' })).not.toContainText('Blake Rivers')
})

for (const [role, who, team] of [['owner', "Martin's bonus", martin], ['marketing', 'Your bonus', nadif]] as const) {
  test(`the ${role === 'owner' ? 'owner' : 'person earning the bonus'} changes a client's rate, and the bonus follows`, async ({ page }) => {
    const { db } = await fakeSupabase(page, { myRole: role, teammates: [team] })
    Object.assign(db.leads[0], paid)
    await page.goto('/bonus')

    const rate = page.getByRole('spinbutton', { name: 'Bonus rate for Avery Stone' })
    await rate.fill('7.5')
    await rate.press('Enter')
    await expect(client(page, 'Avery Stone')).toContainText('Bonus $750')
    await expect(page.getByRole('region', { name: who }).getByRole('definition')).toHaveText(['$750', '$0', '$750'])
    await expect.poll(() => db.leads[0].rate).toBe(7.5)
  })
}

test('a blank or impossible rate puts the old one back, and nothing is saved', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'marketing', teammates: [nadif] })
  Object.assign(db.leads[0], paid)
  await page.goto('/bonus')

  const rate = page.getByRole('spinbutton', { name: 'Bonus rate for Avery Stone' })
  await rate.fill('')
  await rate.press('Enter')
  await expect(rate).toHaveValue('5')
  await rate.fill('150')
  await rate.press('Enter')
  await expect(rate).toHaveValue('5')
  await rate.fill('6')
  await rate.press('Enter')
  await expect.poll(() => db.leads[0].rate).toBe(6)
  // Only the last one was saved.
  expect(db.lead_history.map((h) => h.changes)).toEqual([{ rate: { from: 5, to: 6 } }])
})

test("a payment added on the Bonus page goes on the client's lead", async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'marketing', teammates: [nadif] })
  Object.assign(db.leads[0], paid)
  await page.goto('/bonus')

  const section = page.getByRole('region', { name: 'Clients' })
  await section.getByRole('button', { name: 'Add a payment' }).click()
  const form = section.getByRole('form', { name: 'Add a payment' })
  await expect(form.getByRole('combobox', { name: 'Client' })).toHaveValue('lead-1')
  await form.getByRole('spinbutton', { name: 'Amount' }).fill('2000')
  await form.getByRole('button', { name: 'Save payment' }).click()
  await expect(form).toBeHidden()
  await expect(client(page, 'Avery Stone')).toContainText('Bonus $600')
  await expect(page.getByRole('region', { name: 'Your bonus' }).getByRole('definition')).toHaveText(['$600', '$0', '$600'])
  await expect.poll(() => db.leads[0].payments).toEqual([paid.payments[0], { date: daysFromNow(0), amount: 2000 }])
  expect(db.leads[0].stage).toBe('Paid / started')
})

test('a payment from a lead that had not paid yet makes them a client', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'owner', teammates: [martin] })
  Object.assign(db.leads[0], paid)
  await page.goto('/bonus')

  const section = page.getByRole('region', { name: 'Clients' })
  await section.getByRole('button', { name: 'Add a payment' }).click()
  const form = section.getByRole('form', { name: 'Add a payment' })
  await form.getByRole('combobox', { name: 'Client' }).selectOption({ label: 'Blake Rivers' })
  await expect(form).toContainText('Saving moves Blake Rivers to Paid / started.')
  await form.getByRole('spinbutton', { name: 'Amount' }).fill('1500')
  await form.getByRole('button', { name: 'Save payment' }).click()

  // The latest payment first.
  await expect(clients(page)).toHaveCount(2)
  await expect(clients(page).first()).toContainText('Blake Rivers')
  await expect.poll(() => db.leads[1].stage).toBe('Paid / started')
  expect(db.leads[1].payments).toEqual([{ date: daysFromNow(0), amount: 1500 }])
})

test("a client's name opens their lead over the Bonus page", async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'owner', teammates: [martin] })
  Object.assign(db.leads[0], paid)
  await page.goto('/bonus')

  await page.getByRole('list', { name: 'Clients' }).getByRole('button', { name: 'Avery Stone' }).click()
  await expect(page).toHaveURL('/bonus?lead=lead-1')
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('the bonus card on Home links to the Bonus page, which lists every payout', async ({ page }) => {
  const { db } = await fakeSupabase(page, { myRole: 'owner', teammates: [martin] })
  Object.assign(db.leads[0], paid)
  for (let i = 1; i <= 6; i++)
    db.bonus_payouts.push({ id: `p${i}`, amount: 10 * i, paid_on: daysFromNow(-i), note: '', paid_by: ME, created_at: `${daysFromNow(-i)}T10:00:00Z` })
  await page.goto('/')

  const card = page.getByRole('region', { name: "Martin's bonus" })
  await expect(card.getByRole('list', { name: 'Payouts' }).getByRole('listitem')).toHaveCount(5)
  await card.getByRole('link', { name: "See each client's bonus" }).click()
  await expect(page).toHaveURL('/bonus')
  const payouts = page.getByRole('region', { name: 'Payouts' })
  await expect(payouts.getByRole('listitem')).toHaveCount(6)
  await expect(payouts.getByRole('button', { name: 'Record a payout' })).toBeVisible()
})

test('on a computer the sidebar has the Bonus page', async ({ page }) => {
  test.skip(isPhone(page), 'Phones reach it from the bonus card on Home')
  await fakeSupabase(page, { myRole: 'marketing', teammates: [nadif] })
  await page.goto('/leads')

  const link = page.getByRole('navigation', { name: 'Sections' }).filter({ visible: true }).getByRole('link', { name: 'Bonus' })
  await link.click()
  await expect(page).toHaveURL('/bonus')
  await expect(link).toHaveAttribute('aria-current', 'page')
})

test('on a small phone the Bonus page fits, and each rate is easy to tap', async ({ page }) => {
  test.skip(!isPhone(page), 'Phones only')
  await page.setViewportSize({ width: 375, height: 667 })
  const { db } = await fakeSupabase(page, { myRole: 'marketing', teammates: [nadif] })
  Object.assign(db.leads[0], paid, { name: 'Alexandra Montgomery-Whitfield' })
  await page.goto('/bonus')

  const rate = page.getByRole('spinbutton', { name: 'Bonus rate for Alexandra Montgomery-Whitfield' })
  await expect(rate).toBeVisible()
  expect((await rate.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})
