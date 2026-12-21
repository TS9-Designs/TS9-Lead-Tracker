import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768
// The smallest iPhone still in use.
const SMALL = { width: 375, height: 667 }

/** Text that does not fit its box, by the name read out for it. */
const cutOff = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.getAttribute('aria-label') ?? el.textContent),
  )

test('on a small phone every stage in a lead window is named in full', async ({ page }) => {
  test.skip(!isPhone(page), 'Phones only')
  await page.setViewportSize(SMALL)
  await fakeSupabase(page)
  await page.goto('/leads?lead=lead-1')
  const stages = page.getByRole('dialog').getByRole('group', { name: 'Stage' })
  await expect(stages.getByRole('button', { name: 'Contacted' })).toBeVisible()
  expect(await cutOff(page, '[role="dialog"] [role="group"][aria-label="Stage"] button')).toEqual([])
})

test('on a small phone the search hint and the section tabs fit', async ({ page }) => {
  test.skip(!isPhone(page), 'Phones only')
  await page.setViewportSize(SMALL)
  await fakeSupabase(page)
  await page.goto('/leads')
  const search = page.getByRole('searchbox', { name: 'Search leads' })
  await expect(search).toHaveAttribute('placeholder', 'Search leads')
  const fits = await search.evaluate((el: HTMLInputElement) => {
    const style = getComputedStyle(el)
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    return ctx.measureText(el.placeholder).width <= el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  })
  expect(fits).toBe(true)
  expect(await cutOff(page, 'nav[aria-label="Sections"] a')).toEqual([])
})

test('on a phone, pickers are big enough that Safari does not zoom into them', async ({ page }) => {
  test.skip(!isPhone(page), 'Phones only')
  await fakeSupabase(page)
  await page.goto('/leads')
  const pill = page.getByRole('combobox', { name: 'Stage for Avery Stone' })
  expect(await pill.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16)
})

test('the theme can follow the device, and changes with it', async ({ page }) => {
  await fakeSupabase(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/settings')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'light')
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Match device' }).click()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html).toHaveAttribute('data-theme', 'light')
  // Kept on this device, and in place before the page draws.
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await expect(html).toHaveAttribute('data-theme', 'dark')
})

test('dashboard sections are switched on and off with switches', async ({ page }) => {
  await fakeSupabase(page)
  await page.goto('/settings')
  const texts = page.getByRole('switch', { name: 'Texts' })
  await expect(texts).toBeChecked()
  await texts.click()
  await expect(texts).not.toBeChecked()
})
