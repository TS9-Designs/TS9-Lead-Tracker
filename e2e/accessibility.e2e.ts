import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { fakeSupabase } from './fake-supabase'

/**
 * Automatic accessibility checks (axe): missing labels, colour contrast, broken ARIA, keyboard traps and the like.
 * Every page, and the lead window, in both themes. A failure lists each problem and the element it was found on.
 */

async function check(page: Page) {
  // Let the page settle: fonts, loading placeholders and the opening animation.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await page.waitForTimeout(300)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  const found = violations.map((v) => `${v.id}: ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(' ')}`).join('\n')}`)
  expect(found, found.join('\n\n')).toEqual([])
}

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      const fake = await fakeSupabase(page)
      Object.assign(fake.db.leads[0], { email: 'avery@example.com', payments: [{ date: '2026-12-01', amount: 2500 }], rate: 5 })
      await page.addInitScript((t) => localStorage.setItem('ts9-theme', t), theme)
    })

    for (const path of ['/', '/leads', '/months', '/bonus', '/settings', '/profile']) {
      test(`${path} has no accessibility problems`, async ({ page }) => {
        await page.goto(path)
        await check(page)
      })
    }

    test('the lead window has no accessibility problems', async ({ page }) => {
      await page.goto('/leads')
      await page.getByRole('button', { name: 'Avery Stone', exact: true }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await check(page)
    })

    test('the add lead form has no accessibility problems', async ({ page }) => {
      await page.goto('/leads')
      await page.getByRole('button', { name: 'Add lead' }).click()
      await check(page)
    })
  })
}
