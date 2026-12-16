import { expect, test } from '@playwright/test'
import { fakeSupabase, unfold } from './fake-supabase'

for (const how of ['Escape', 'Back', 'Close'] as const)
  test(`what you typed in a lead is saved when you close it with ${how}`, async ({ page }) => {
    const { db } = await fakeSupabase(page)
    await page.goto('/leads?lead=lead-1')
    const dialog = page.getByRole('dialog')
    await unfold(dialog, 'Contact')
    await dialog.getByRole('textbox', { name: 'Email for Avery Stone' }).fill('avery@example.com')
    if (how === 'Escape') await page.keyboard.press('Escape')
    else if (how === 'Back') {
      // As when it was opened from the list, so Back closes it rather than leaving the tracker.
      await page.evaluate(() => {
        history.replaceState(null, '', '/leads')
        history.pushState({ overlay: true }, '', '/leads?lead=lead-1')
      })
      await page.goBack()
    } else await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(dialog).toBeHidden()
    await expect.poll(() => db.leads.find((l) => l.id === 'lead-1')?.email).toBe('avery@example.com')
  })

test('a payment amount typed just before swiping back is kept', async ({ page }) => {
  const { db } = await fakeSupabase(page)
  await page.goto('/leads')
  await page.evaluate(() => history.pushState({ overlay: true }, '', '/leads?lead=lead-1'))
  await page.evaluate(() => dispatchEvent(new PopStateEvent('popstate')))
  const dialog = page.getByRole('dialog')
  await unfold(dialog, 'Price, rate and payments')
  await dialog.getByRole('button', { name: '+ Add a payment' }).click()
  await dialog.getByRole('textbox', { name: 'Amount paid' }).fill('2500')
  await page.goBack()
  await expect(dialog).toBeHidden()
  await expect.poll(() => ((db.leads.find((l) => l.id === 'lead-1')?.payments ?? []) as { amount: number }[]).map((p) => p.amount)).toEqual([2500])
})
