import { expect, test, type Page } from '@playwright/test'
import { daysFromNow, fakeSupabase, ME } from './fake-supabase'

/**
 * On a phone, every button, link and field takes a fingertip: Apple asks for 44 by 44 points. A tap anywhere in a
 * 44px cross at the middle of each one has to land on it, or on its label, and not on something else.
 */
async function hardToTap(page: Page, scope = 'body') {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  return page.evaluate((scope) => {
    const out: string[] = []
    for (const el of document.querySelector(scope)!.querySelectorAll<HTMLElement>('a[href], button, input:not([type=hidden]), select, textarea, summary')) {
      // Left out: what a phone doesn't show, and pickers a button opens.
      if (el.getBoundingClientRect().width <= 1 || el.closest('[aria-hidden="true"]')) continue
      el.scrollIntoView({ block: 'center', inline: 'center' })
      const r = el.getBoundingClientRect()
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
      const labels = [...((el as HTMLInputElement).labels ?? [])]
      // Off the screen counts as a hit: the edge stops the finger.
      const lands = (hit: Element | null) => !hit || el.contains(hit) || labels.some((l) => l.contains(hit))
      if (![[0, -21], [0, 21], [-21, 0], [21, 0]].every(([dx, dy]) => lands(document.elementFromPoint(x + dx, y + dy))))
        out.push(`${(el.getAttribute('aria-label') || el.innerText || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)} (${Math.round(r.width)}×${Math.round(r.height)})`)
    }
    return out
  }, scope)
}

test.beforeEach(async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1000) >= 768, 'Phones only')
  const { db } = await fakeSupabase(page, { myRole: 'marketing', teammates: [{ email: 'nadif@example.com', name: 'Nadif', role: 'owner' }] })
  Object.assign(db.leads[0], { stage: 'Paid / started', rate: 5, quote: 20000, payments: [{ date: daysFromNow(-5), amount: 10000 }] })
  db.bonus_payouts.push(
    { id: 'p1', amount: 200, paid_on: daysFromNow(-3), note: 'Part of December', paid_by: ME, created_at: `${daysFromNow(-3)}T10:00:00Z` },
    { id: 'p2', amount: 100, paid_on: daysFromNow(-8), note: 'November', paid_by: 'nadif@example.com', created_at: `${daysFromNow(-8)}T10:00:00Z` },
  )
})

for (const path of ['/', '/leads', '/months', '/activity', '/bonus', '/replies', '/website', '/competitors', '/settings', '/profile']) {
  test(`on a phone, everything on ${path} is easy to tap`, async ({ page }) => {
    await page.goto(path)
    expect(await hardToTap(page)).toEqual([])
  })
}

test('on a phone, the forms are easy to tap', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Record a payout' }).click()
  expect(await hardToTap(page, 'form[aria-label="Record a payout"]')).toEqual([])

  await page.goto('/bonus')
  await page.getByRole('button', { name: 'Add a payment' }).click()
  expect(await hardToTap(page, 'form[aria-label="Add a payment"]')).toEqual([])

  await page.goto('/leads')
  await page.getByRole('button', { name: 'Add lead' }).click()
  expect(await hardToTap(page, 'main')).toEqual([])
})

test('on a phone, the notifications and the lead window are easy to tap', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Notifications/ }).click()
  expect(await hardToTap(page, '[role="region"][aria-label="Notifications"]')).toEqual([])

  await page.goto('/leads?lead=lead-1')
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await hardToTap(page, 'dialog')).toEqual([])
})
