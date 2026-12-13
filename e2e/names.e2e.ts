import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { ME, fakeSupabase } from './fake-supabase'

test('the name you choose on your profile is how the team sees you', async ({ page }) => {
  const fake = await fakeSupabase(page, { teammates: [{ email: 'nadif@ts9designs.com', name: 'Nadif H.' }] })
  fake.db.lead_history.push({ id: 'h1', lead_id: 'lead-1', action: 'changed', changes: { stage: { from: 'New lead', to: 'Contacted' } }, changed_by: 'nadif@ts9designs.com', changed_at: new Date().toISOString() })

  await page.goto('/activity')
  await expect(page.getByRole('region', { name: 'Summary' })).toContainText('Nadif H. moved 1 lead to Contacted.')

  await page.goto('/profile')
  const field = page.getByRole('textbox', { name: 'Your name' })
  await expect(field).toHaveValue('tester')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])

  await field.fill('Tess')
  await field.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Saved')
  expect(fake.team.find((r) => r.email === ME)?.name).toBe('Tess')
  await expect(page.getByRole('heading', { name: 'Profile' }).locator('..').locator('..')).toContainText('Tess')

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(', Tess.')

  // The picture shows the first letter of the chosen name.
  await page.goto('/profile')
  await expect(page.getByRole('textbox', { name: 'Your name' })).toHaveValue('Tess')
  await page.getByRole('textbox', { name: 'Your name' }).fill('Zed')
  await page.getByRole('textbox', { name: 'Your name' }).press('Enter')
  await expect(page.getByRole('status')).toHaveText('Saved')
  await expect(page.locator('main span[aria-hidden]').filter({ hasText: /^Z$/ })).toHaveCount(1)

  // Clearing it goes back to the name from your email.
  await page.goto('/profile')
  await expect(page.getByRole('textbox', { name: 'Your name' })).toHaveValue('Zed')
  await page.getByRole('textbox', { name: 'Your name' }).fill('')
  await page.getByRole('textbox', { name: 'Your name' }).blur()
  await expect(page.getByRole('status')).toHaveText('Saved')
  expect(fake.team.find((r) => r.email === ME)?.name).toBeNull()
  await expect(page.getByRole('textbox', { name: 'Your name' })).toHaveValue('tester')
})
