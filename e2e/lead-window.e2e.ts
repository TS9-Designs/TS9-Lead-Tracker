import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase, onUpdate } from './fake-supabase'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768

async function open(page: Page) {
  const { db } = await fakeSupabase(page)
  Object.assign(db.leads[0], { email: 'avery@example.com', quote: 48000, payments: [{ date: '2026-12-01', amount: 12000 }] })
  db.lead_updates.push({ id: 'u-1', lead_id: 'lead-1', body: 'Measured the kitchen', author: 'tester@example.com', created_at: '2026-12-01T10:00:00Z' })
  await page.goto('/leads?lead=lead-1')
  const dialog = page.getByRole('dialog', { name: 'Avery Stone' })
  await expect(dialog.getByText('Measured the kitchen')).toBeVisible()
  return dialog
}

test('on a phone, everything in a lead window is big enough to tap, with every section open', async ({ page }) => {
  test.skip(!isPhone(page), 'Phones only')
  const dialog = await open(page)
  const folded = dialog.getByRole('button', { expanded: false })
  while (await folded.count()) await folded.first().click()

  // Apple's 44 pt. A field inside a tile counts as the whole tile, which is what takes the tap.
  const small = await dialog.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>('button, a, input, select, textarea')]
      .filter((el) => el.checkVisibility())
      .map((el) => {
        const r = (el.closest('label') ?? el).getBoundingClientRect()
        return { name: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }
      })
      .filter(({ w, h }) => w < 44 || h < 36),
  )
  // The quick-update chips are 36 tall, to fit two rows of them; everything else is at least 44.
  expect(small).toEqual([])
  const short = await dialog.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>('button, a, input, select, textarea')]
      .filter((el) => el.checkVisibility() && !el.closest('[aria-label="Quick updates"]'))
      .filter((el) => (el.closest('label') ?? el).getBoundingClientRect().height < 44)
      .map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30)),
  )
  expect(short).toEqual([])
})

test('on a phone, fields are 16px so Safari does not zoom in on them', async ({ page }) => {
  test.skip(!isPhone(page), 'Phones only')
  const dialog = await open(page)
  await dialog.getByRole('button', { name: /^Contact\s/ }).click()
  for (const field of [dialog.getByLabel('New progress update'), dialog.getByLabel('Email for Avery Stone'), dialog.getByLabel('Looked after by')])
    expect(parseFloat(await field.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16)
})

test('on a phone, details fold to a row with a summary; on a computer they show in full', async ({ page }) => {
  const dialog = await open(page)
  const email = dialog.getByLabel('Email for Avery Stone')
  if (!isPhone(page)) {
    await expect(email).toBeVisible()
    await expect(dialog.getByRole('button', { name: /^Contact\s/ })).toBeHidden()
    return
  }
  const row = dialog.getByRole('button', { name: /^Contact\s/ })
  await expect(row).toContainText('555 0100 · avery@example.com')
  await expect(email).toBeHidden()
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await expect(email).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^Price, rate and payments\s/ })).toContainText('$48,000 quoted · 1 payment')
})

test('Edit and Remove on an update are in a menu that the keyboard can use, and Escape closes only the menu', async ({ page }) => {
  const dialog = await open(page)
  const entry = dialog.getByRole('list', { name: 'Progress updates' }).getByRole('listitem').first()
  const more = entry.getByRole('button', { name: 'More for this update' })
  await more.click()
  await expect(entry.getByRole('menuitem', { name: 'Edit' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(entry.getByRole('menuitem', { name: 'Remove' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(entry.getByRole('menu')).toBeHidden()
  await expect(more).toBeFocused()
  await expect(dialog).toBeVisible()

  await onUpdate(entry, 'Remove')
  await expect(dialog.getByText('Measured the kitchen')).toBeHidden()
})

test('a stage name is never cut short, and screen readers hear it in full', async ({ page }) => {
  const dialog = await open(page)
  const booked = dialog.getByRole('group', { name: 'Stage' }).getByRole('button', { name: 'Call booked' })
  await expect(booked).toHaveText('Booked')
  expect(await booked.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})
